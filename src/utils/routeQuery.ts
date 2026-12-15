import type { LocationQuery, LocationQueryValue, Router } from 'vue-router'

/**
 * Changes to a page's query, by key: a value to set, or undefined to remove the key.
 */
export type RouteQueryPatch = Record<
  string,
  LocationQueryValue | Array<LocationQueryValue> | undefined
>

/**
 * The query with the patch's changes: keys set to undefined are removed, others are set.
 */
export function applyRouteQueryPatch(query: LocationQuery, patch: RouteQueryPatch): LocationQuery {
  const result: LocationQuery = { ...query }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete result[key]
    } else {
      result[key] = value
    }
  }

  return result
}

function toValues(value: LocationQueryValue | Array<LocationQueryValue> | undefined) {
  return Array.isArray(value) ? value : [value]
}

/**
 * Whether two queries have the same keys with the same values, in the same order for a key with several values.
 */
export function isSameRouteQuery(query1: LocationQuery, query2: LocationQuery): boolean {
  const keys1 = Object.keys(query1)
  if (keys1.length !== Object.keys(query2).length) {
    return false
  }

  return keys1.every((key) => {
    const values1 = toValues(query1[key])
    const values2 = toValues(query2[key])
    return (
      values1.length === values2.length && values1.every((value, index) => value === values2[index])
    )
  })
}

interface PendingPatch {
  path: string
  patch: RouteQueryPatch
}

const routerToPendingPatchMap = new WeakMap<Router, PendingPatch>()
// The query of the page's last replace that hasn't finished, which the next patch builds on
const routerToReplacingMap = new WeakMap<Router, { path: string; query: LocationQuery }>()
// Where the router's navigation under way is going, while one is, by router
const routerToNavigationPathMap = new WeakMap<Router, string>()
const trackedRouters = new WeakSet<Router>()

// Follows the router's navigations, to tell when one is under way (vue-router has no way to ask)
function trackNavigations(router: Router) {
  if (trackedRouters.has(router)) {
    return
  }
  trackedRouters.add(router)
  router.beforeEach((to) => {
    routerToNavigationPathMap.set(router, to.path)
  })
  const endNavigation = () => routerToNavigationPathMap.delete(router)
  router.afterEach(endNavigation)
  router.onError(endNavigation)
}

/**
 * Changes the current page's query in place (router.replace, so Back leaves the page rather than stepping through
 * each change). The changes made at the same moment (e.g. by a page's tabs and its table as they show) become one
 * replace, built on the latest query: replacing with a query read from the route at each change would lose all but
 * the last change, as a replace takes a few ticks to show in the route. Nothing changes when the user has left the
 * page by then or is leaving it (a replace would cancel their navigation, e.g. a search applying as they click a
 * link), or when the query would stay the same.
 */
export function replaceRouteQuery(router: Router, patch: RouteQueryPatch): void {
  trackNavigations(router)

  const pending = routerToPendingPatchMap.get(router)
  if (pending) {
    Object.assign(pending.patch, patch)
    return
  }

  const entry: PendingPatch = { path: router.currentRoute.value.path, patch: { ...patch } }
  routerToPendingPatchMap.set(router, entry)
  queueMicrotask(() => {
    routerToPendingPatchMap.delete(router)

    const route = router.currentRoute.value
    const navigationPath = routerToNavigationPathMap.get(router)
    if (
      route.path !== entry.path ||
      (navigationPath !== undefined && navigationPath !== entry.path)
    ) {
      return
    }

    const replacing = routerToReplacingMap.get(router)
    const baseQuery = replacing?.path === route.path ? replacing.query : route.query
    const query = applyRouteQueryPatch(baseQuery, entry.patch)
    if (isSameRouteQuery(query, baseQuery)) {
      return
    }

    const replacement = { path: route.path, query }
    routerToReplacingMap.set(router, replacement)
    void router.replace({ path: route.path, query, hash: route.hash }).finally(() => {
      if (routerToReplacingMap.get(router) === replacement) {
        routerToReplacingMap.delete(router)
      }
    })
  })
}
