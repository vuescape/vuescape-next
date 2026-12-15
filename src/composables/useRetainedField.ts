import type { Ref } from 'vue'
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRetainConfig, useRetainQueryStore } from '../stores/useRetainQueryStore'
import { replaceRouteQuery } from '../utils/routeQuery'

/**
 * A value kept in the page's query under queryKey (and in the retain store, see installRetainQueryGuards) when the
 * route opts in with meta.retain; otherwise a plain ref holding defaultValue. It starts from the query, else the
 * retain store, else defaultValue, as the component sets up, so its first render already shows it.
 */
export function useRetainedField<T>(
  queryKey: string,
  defaultValue: T,
  encode?: (v: T) => string,
  decode?: (v: string) => T,
  // optional override to disable URL syncing even if route.meta is true
  forceUrlSync?: boolean,
): { value: Ref<T> } {
  const route = useRoute()
  const router = useRouter()
  const retained = useRetainQueryStore()

  const retainConfig = getRetainConfig(route)
  const routeWantsRetention = !!retainConfig
  const syncUrl = forceUrlSync ?? routeWantsRetention

  function save(v: T) {
    const encoded = encode ? encode(v) : String(v)
    retained.save({ ...route, query: { ...route.query, [queryKey]: encoded } } as any)
    if (syncUrl && route.query[queryKey] !== encoded) {
      replaceRouteQuery(router, { [queryKey]: encoded })
    }
  }

  function getInitialValue(): T {
    if (!routeWantsRetention) {
      return defaultValue
    }
    const fromQueryRaw = route.query[queryKey]
    const fromStoreRaw = retained.restore(route)?.[queryKey]
    const first =
      typeof fromQueryRaw === 'string'
        ? fromQueryRaw
        : typeof fromStoreRaw === 'string'
          ? fromStoreRaw
          : undefined

    return first != null ? (decode ? decode(first) : (first as unknown as T)) : defaultValue
  }

  const value = ref(getInitialValue()) as Ref<T>
  if (routeWantsRetention) {
    save(value.value)
  }

  watch(
    value,
    (v, prev) => {
      if (!routeWantsRetention || Object.is(v, prev)) {
        return
      }
      save(v)
    },
    { flush: 'post' },
  )

  const result = { value }
  return result
}
