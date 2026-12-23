<script lang="ts">
/**
 * TableTabs @component
 *
 * This is a Vue Single File Component (SFC) that renders a collection of TabComponents.
 *
 * Tabs are lazy loaded so that @see VuescapeTable is rendered when using VirutalScroller.
 * If lazy loading is not used, the table will not render any rows. The consequence of lazy
 * loading is that the table is created and destroyed each time the tab is selected, so this
 * component keeps each tab's table state while the user is on another tab: its scroll position,
 * search, filters and sort (TableViewState), which the table starts from when its tab shows again,
 * as tabs in an app do.
 *
 * When the route opts in (meta.retain), the selected tab is in the page's query (`tab`), and with
 * meta.retain.tableState the shown tab's table state is too, so a reload or a shared link shows the
 * tab as it was; the other tabs' are kept only while the page is open.
 *
 * A tab may be deferred: it has no table, only an onSelectAction that loads its content. A load action
 * (action.load) gets the tab with its table from the host (LoadActionHandlerKey) every time the tab is
 * shown, so its rows are never older than the last switch to it: only the shown tab's table is kept, and
 * the tabs may come with the table of the one shown first, saving its first load. The load gets either
 * the tab, which updates its label and badge, or the page's report layouts with that tab shown (see
 * readLoadedTableTabs), which update every tab's label and badge. Meanwhile the tab shows a spinner, or a Try again
 * button when the load fails. Another action, e.g. a navigation to the route that renders the report
 * with that tab's table, is performed as it is. The tab named by activeTabId is shown initially, or else
 * the first tab with a table.
 *
 * A tab whose rows are replaced while it isn't shown (it loads them again, or new tabs arrive, e.g. the
 * page's Refresh) starts at the top; its search, filters and sort stay, applied to the new rows.
 *
 * A tab's badge, e.g. how many items it holds, is shown after its label.
 *
 * The shown tab's table puts its search and row count in the row of tabs, to their right, rather than above itself.
 * Only the shown tab's table exists (lazy), so they are always its. Without a row of tabs they stay above the table.
 * An ancestor may add something at the end of the row, e.g. its page's Refresh button (TableTabsRowEndKey).
 *
 * Choosing a tab with a table cross-fades to it once its new table is laid out (crossFade), rather than showing the
 * table build: its rows, column widths and height take a few frames to settle.
 *
 * @prop {TableTabsProps} - the TableTabs props
 *
 */
export default {}
</script>

<script lang="ts" setup>
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import { defineAsyncComponent } from 'vue'

import type { SelectChangeEvent } from 'primevue/select'
import { computed, inject, provide, ref, shallowRef, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  LoadActionHandlerKey,
  TableTabsRowEndKey,
  VuescapeTableToolbarTargetKey,
} from './injectionKeys'
import vLoading from '../directives/loading'
import { useRetainedField } from '../composables/useRetainedField'
import { isTableStateInQuery } from '../stores/useRetainQueryStore'
import { readLoadedTableTabs } from '../utils/loadedTableTabs'
import type { LoadedTableTabs } from '../utils/loadedTableTabs'
import { replaceRouteQuery } from '../utils/routeQuery'
import { getTableViewQueryKeys, INITIAL_TABLE_VIEW_STATE } from '../utils/tableViewState'
import type { TableViewState } from '../utils/tableViewState'
import type { TableTabsProps } from '../models/componentProps/TableTabsProps'
import type { Action } from '../models/dynamic-ui/actions/Action'
import type { TableTab } from '../models/dynamic-ui/TableTab'
import type { BadgeSeverity } from '../models/dynamic-ui/BadgeSeverity'
import { handleNavigationActionAsync } from '../models/dynamic-ui/actions/ActionHandlers'
import { ReportPaneKind } from '../models/feature/ReportPaneKind'
import { useActionStore } from '../stores/useActionStore'
import { canCrossFade, crossFade } from '../utils/crossFade'

const VuescapeSelect = defineAsyncComponent(() => import('./VuescapeSelect.vue'))
const VuescapeTable = defineAsyncComponent(() => import('./VuescapeTable.vue'))

// The longest a tab switch waits for the new table before showing it as it is: the page doesn't respond meanwhile
const TAB_CROSS_FADE_MAX_WAIT_MS = 300

const props = defineProps<TableTabsProps>()

const actionStore = useActionStore()
const route = useRoute()
const router = useRouter()

// What an ancestor puts at the end of the row of tabs, e.g. its page's Refresh button
const rowEnd = inject(TableTabsRowEndKey, undefined)
// Gets a deferred tab with its table, for a tab whose onSelectAction is a load action
const loadActionHandler = inject(LoadActionHandlerKey, undefined)

// The shown tab with its table, when it is one that loads its table each time it's shown
const loadedTab = shallowRef<TableTab>()
// The shown tab's load, while it is under way or once it has failed. Replaced when the user goes to another tab or new
// tabs arrive, so a load they overtook can't show its table.
const tabLoad = shallowRef<{ tabId: string; hasFailed: boolean }>()
// The label and badge each tab last loaded with, until new tabs arrive
const tabIdToLoadedTitleMap = shallowRef(new Map<string, Pick<TableTab, 'label' | 'badge'>>())

// The tabs as they are shown: one that loads its table has it only while it's the shown tab
const shownTabs = computed(() =>
  props.tabs.map((tab) => {
    if (!isLoadTab(tab)) {
      return tab
    }
    const result: TableTab = {
      ...tab,
      ...tabIdToLoadedTitleMap.value.get(tab.id),
      table: loadedTab.value?.id === tab.id ? loadedTab.value.table : undefined,
    }
    return result
  }),
)

// One tab, with no select and nothing at the end of the row, needs no row of tabs
const hasTabRow = computed(() => props.tabs.length > 1 || !!props.selectComponent || !!rowEnd)

// Where the shown tab's table puts its search and row count (see VuescapeTable)
const toolbarTargetId = `${useId()}-table-toolbar`
provide(
  VuescapeTableToolbarTargetKey,
  computed(() => (hasTabRow.value ? `#${toolbarTargetId}` : undefined)),
)

// The tab named by activeTabId, else the first with a table, else the first
function getDefaultTabId(tabs: TableTabsProps['tabs']) {
  const result =
    (tabs.find((tab) => tab.id === props.activeTabId) ?? tabs.find((tab) => tab.table) ?? tabs[0])
      ?.id ?? 'default'
  return result
}

const initialTabId = getDefaultTabId(props.tabs)
const queryKey = 'tab'

// Auto: if route.meta.retain is set, this will sync to URL+store.
// If not, it just behaves like a normal local state ref.
const { value: activeTab } = useRetainedField<string>(queryKey, initialTabId)
// A tab the query names that the tabs don't have (e.g. from an old link) shows the default tab instead
if (!props.tabs.some((tab) => tab.id === activeTab.value)) {
  activeTab.value = initialTabId
}

const selectedEntity = ref<string | null>(null)

// Where each tab's table was scrolled to when the user left it, for the tables whose rows haven't changed since
const tableToInitialScrollPositionMap = new Map<string, number>()

function updateInitialScrollPosition(tabId: string, scrollPosition: number) {
  tableToInitialScrollPositionMap.set(tabId, scrollPosition)
}

// Where the tab's table was left, else where its table asks to start
function getInitialScrollPosition(tab: TableTab) {
  const result =
    tableToInitialScrollPositionMap.get(tab.id) ?? tab.table?.payload?.initialScrollPosition ?? 0
  return result
}

// Whether the shown tab's table puts its search, filters and sort in the page's query (see RetainConfig.tableState)
const isTableStateInRouteQuery = isTableStateInQuery(route)

// Each tab's table state, as its table last reported it, to start from when the tab shows again
const tabIdToViewStateMap = new Map<string, TableViewState>()
// The tab shown first, whose table starts from the page's query when that holds its state
const firstShownTabId = activeTab.value

function updateViewState(tabId: string, viewState: TableViewState) {
  tabIdToViewStateMap.set(tabId, viewState)
}

// Undefined leaves the table to start from the page's query (when it holds the table's state) or else afresh
function getInitialViewState(tabId: string) {
  const result =
    tabIdToViewStateMap.get(tabId) ??
    (tabId === firstShownTabId ? undefined : INITIAL_TABLE_VIEW_STATE)
  return result
}

function isLoadTab(tab: TableTab | undefined) {
  const result = tab?.onSelectAction?.typeName === 'action.load'
  return result
}

/**
 * Loads the shown tab's table, when its onSelectAction is a load action. A tab that comes back without a table counts as
 * a failed load.
 */
async function loadTabAsync(tabId: string) {
  const action = props.tabs.find((tab) => tab.id === tabId)?.onSelectAction
  if (action?.typeName !== 'action.load') {
    return
  }

  const load = { tabId, hasFailed: false }
  tabLoad.value = load
  let loaded: LoadedTableTabs | undefined
  try {
    if (loadActionHandler) {
      loaded = readLoadedTableTabs(await loadActionHandler(action), props.id, tabId)
    } else {
      console.error('No LoadActionHandlerKey is provided to load the tab from', action.payload.url)
    }
  } catch (error) {
    console.error('The tab could not be loaded from', action.payload.url, error)
  }
  // The user went to another tab meanwhile, or new tabs arrived
  if (tabLoad.value !== load) {
    return
  }

  const newTab = loaded?.tab
  if (loaded && newTab?.table) {
    // Its rows may have changed since the user scrolled them
    tableToInitialScrollPositionMap.delete(tabId)
    const titles = new Map(tabIdToLoadedTitleMap.value)
    for (const { id, label, badge } of loaded.titles) {
      titles.set(id, { label, badge })
    }
    tabIdToLoadedTitleMap.value = titles
    loadedTab.value = { ...newTab, id: tabId }
    tabLoad.value = undefined
  } else {
    tabLoad.value = { tabId, hasFailed: true }
  }
}

/** Shows the table the tabs came with for the shown tab, when it is one that loads its table, else loads it */
function showSentTab() {
  const tab = props.tabs.find((t) => t.id === activeTab.value)
  tabLoad.value = undefined
  loadedTab.value = isLoadTab(tab) && tab?.table ? tab : undefined
  if (!loadedTab.value) {
    void loadTabAsync(activeTab.value)
  }
}

// A badge without a severity ('none', null or not given) is shown in contrast, as BadgeSeverity describes
function badgeSeverity(severity: BadgeSeverity | undefined) {
  const result = !severity || severity === 'none' ? 'contrast' : severity
  return result
}

function setEntity(event: SelectChangeEvent) {
  selectedEntity.value = event?.value?.id ?? null
}

function tableKey(tabId: string) {
  const result = `${props.id}::${tabId}::${selectedEntity.value ?? ''}`
  return result
}

// The tab being cross-faded to, and what ends the wait for its table
let pendingTableReady: { tabId: string; resolve: () => void } | undefined

function onTableReady(tabId: string) {
  if (pendingTableReady?.tabId === tabId) {
    pendingTableReady.resolve()
    pendingTableReady = undefined
  }
}

/**
 * Cross-fades to the tab the user chose, when it has a table, ahead of the tab's own click handler: that would switch
 * at once, before the browser has kept the page as it was. Enter and Space on a tab only stop the tab's own handling,
 * since they click it as well.
 */
function onTabRowInput(event: MouseEvent | KeyboardEvent) {
  const tabId = (event.target as Element | null)?.closest<HTMLElement>('[data-table-tab-id]')
    ?.dataset.tableTabId
  const isTabWithTable =
    tabId !== undefined &&
    tabId !== activeTab.value &&
    !!shownTabs.value.find((tab) => tab.id === tabId)?.table
  if (!isTabWithTable || !canCrossFade()) {
    return
  }
  if (event instanceof KeyboardEvent) {
    if (['Enter', 'NumpadEnter', 'Space'].includes(event.code)) {
      event.stopPropagation()
    }
    return
  }

  event.stopPropagation()
  crossFade(
    () =>
      new Promise<void>((resolve) => {
        pendingTableReady = { tabId, resolve }
        activeTab.value = tabId
      }),
    TAB_CROSS_FADE_MAX_WAIT_MS,
  )
}

async function performActionAsync(action: Action) {
  if (action.typeName === 'action.navigate') {
    // This component does not load reports into panes; navigation targets render via the router.
    await handleNavigationActionAsync(action, ReportPaneKind.None, router, () => Promise.resolve())
  } else {
    actionStore.dispatch(action)
  }
}

// New tabs with the same ID (e.g. a refresh, see PaneComponentRenderer) keep the selected tab, unless it's gone. The
// tables not shown start at the top: their rows may have changed. The shown table keeps its place when the new tabs have
// it, updating in place; when they leave it to load, it loads again.
watch(
  () => props.tabs,
  (tabs) => {
    tabIdToLoadedTitleMap.value = new Map()

    if (!tabs.some((tab) => tab.id === activeTab.value)) {
      activeTab.value = getDefaultTabId(tabs)
    }

    for (const tabId of [...tableToInitialScrollPositionMap.keys()]) {
      if (tabId !== activeTab.value) {
        tableToInitialScrollPositionMap.delete(tabId)
      }
    }

    showSentTab()
  },
)

watch(activeTab, async (tabId, previousTabId) => {
  // The tab left keeps its table state here, not in the query, where the shown tab's table puts its own
  const previousTable = shownTabs.value.find((tab) => tab.id === previousTabId)?.table
  if (isTableStateInRouteQuery && previousTable) {
    replaceRouteQuery(
      router,
      Object.fromEntries(
        getTableViewQueryKeys(previousTable.payload).map((key) => [key, undefined]),
      ),
    )
  }

  // New tabs without the tab shown before have already shown this one (showSentTab)
  if (loadedTab.value?.id === tabId || tabLoad.value?.tabId === tabId) {
    return
  }
  loadedTab.value = undefined
  tabLoad.value = undefined

  const action = props.tabs.find((tab) => tab.id === tabId)?.onSelectAction
  if (action?.typeName === 'action.load') {
    await loadTabAsync(tabId)
  } else if (action) {
    await performActionAsync(action)
  }
})

// The tab shown first may be without its table too, e.g. the tab a link names
showSentTab()
</script>

<template>
  <Tabs v-model:value="activeTab" :lazy="true">
    <!-- The search and row count wrap below the tabs when the row is too narrow for both -->
    <div
      class="flex flex-wrap items-center gap-x-4"
      v-if="hasTabRow"
      @click.capture="onTabRowInput"
      @keydown.capture="onTabRowInput"
    >
      <TabList>
        <Tab v-for="tab in shownTabs" :key="tab.id" :value="tab.id" :data-table-tab-id="tab.id">
          <span class="inline-flex items-center gap-2">
            {{ tab.label }}
            <Badge
              v-if="tab.badge"
              :value="tab.badge.text"
              :severity="badgeSeverity(tab.badge.severity)"
            />
          </span>
        </Tab>
      </TabList>
      <div :id="toolbarTargetId" class="flex-auto"></div>
      <component :is="rowEnd" v-if="rowEnd" />
      <div class="mr-5" v-if="props.selectComponent">
        <VuescapeSelect
          :key="`${props.id}-${props.selectComponent.payload.id}`"
          @change="setEntity"
          v-bind="props.selectComponent.payload"
        ></VuescapeSelect>
      </div>
    </div>
    <TabPanels>
      <TabPanel v-for="tab in shownTabs" :key="tab.id" :value="tab.id">
        <VuescapeTable
          v-if="tab.table"
          v-bind="tab.table.payload"
          :id="tableKey(tab.id)"
          :initialScrollPosition="getInitialScrollPosition(tab)"
          :initialViewState="getInitialViewState(tab.id)"
          @update:scrollPosition="updateInitialScrollPosition(tab.id, $event)"
          @update:viewState="updateViewState(tab.id, $event)"
          @ready="onTableReady(tab.id)"
        ></VuescapeTable>
        <div
          v-else-if="tabLoad?.tabId === tab.id && tabLoad.hasFailed"
          class="flex items-center gap-4 py-4"
        >
          <p>This tab could not be loaded.</p>
          <Button
            label="Try again"
            severity="secondary"
            outlined
            size="small"
            @click="void loadTabAsync(tab.id)"
          />
        </div>
        <div v-else-if="isLoadTab(tab)" v-loading="true" class="h-64"></div>
        <div v-else-if="!tab.onSelectAction">No Results Found</div>
      </TabPanel>
    </TabPanels>
  </Tabs>
</template>

<style>
/* A tab switch's cross-fade (crossFade), quicker than the browser's default, as it only shows the new table */
html.vuescape-cross-fade::view-transition-group(*),
html.vuescape-cross-fade::view-transition-old(*),
html.vuescape-cross-fade::view-transition-new(*) {
  animation-duration: 150ms;
}
</style>
