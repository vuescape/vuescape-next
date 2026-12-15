import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { applyRouteQueryPatch, isSameRouteQuery, replaceRouteQuery } from '../routeQuery'

describe('applyRouteQueryPatch', () => {
  it('should set the values given and remove the keys set to undefined', () => {
    // Act
    const actual = applyRouteQueryPatch(
      { tab: 'failures', status: 'Failed', q: 'acme' },
      { status: ['Failed', 'On Hold'], q: undefined, sort: '-processed' },
    )

    // Assert
    expect(actual).toEqual({ tab: 'failures', status: ['Failed', 'On Hold'], sort: '-processed' })
  })
})

describe('isSameRouteQuery', () => {
  it('should compare keys and values, a single value the same as a list of one', () => {
    expect(isSameRouteQuery({ a: '1', b: ['x', 'y'] }, { b: ['x', 'y'], a: ['1'] })).toBe(true)
    expect(isSameRouteQuery({ b: ['x', 'y'] }, { b: ['y', 'x'] })).toBe(false)
    expect(isSameRouteQuery({ a: '1' }, { a: '1', b: '2' })).toBe(false)
  })
})

describe('replaceRouteQuery', () => {
  function createTestRouter() {
    return createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/mapping', component: { template: '<div />' } },
        { path: '/lockers/:lockerId', component: { template: '<div />' } },
      ],
    })
  }

  let router: ReturnType<typeof createTestRouter>

  beforeEach(async () => {
    router = createTestRouter()
    await router.push('/mapping?tab=onboarding&status=Failed')
  })

  it('should make the changes made at the same moment one replace', async () => {
    // Arrange
    const replaceSpy = vi.spyOn(router, 'replace')

    // Act
    replaceRouteQuery(router, { tab: 'failures', status: undefined })
    replaceRouteQuery(router, { q: 'acme' })
    await flushPromises()

    // Assert
    expect(replaceSpy).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.query).toEqual({ tab: 'failures', q: 'acme' })
  })

  it('should build on a replace that has not finished yet', async () => {
    // Act
    replaceRouteQuery(router, { tab: 'failures' })
    await Promise.resolve()
    replaceRouteQuery(router, { q: 'acme' })
    await flushPromises()

    // Assert
    expect(router.currentRoute.value.query).toEqual({
      tab: 'failures',
      status: 'Failed',
      q: 'acme',
    })
  })

  it('should not replace when the query would stay the same', async () => {
    // Arrange
    const replaceSpy = vi.spyOn(router, 'replace')

    // Act
    replaceRouteQuery(router, { tab: 'onboarding', sort: undefined })
    await flushPromises()

    // Assert
    expect(replaceSpy).not.toHaveBeenCalled()
  })

  it('should change nothing while the user is leaving the page, rather than cancel their navigation', async () => {
    // Arrange: the navigation waits, as one does while it loads the next page's code
    replaceRouteQuery(router, { tab: 'onboarding' })
    await flushPromises()
    let finishLoading = () => {}
    router.beforeResolve(() => new Promise<void>((resolve) => (finishLoading = resolve)))
    const navigation = router.push('/lockers/1')
    await flushPromises()

    // Act
    replaceRouteQuery(router, { q: 'acme' })
    await flushPromises()
    finishLoading()
    await navigation

    // Assert
    expect(router.currentRoute.value.fullPath).toBe('/lockers/1')
  })
})
