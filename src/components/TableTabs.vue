<script lang="ts">
/**
 * TableTabs @component
 *
 * This is a Vue Single File Component (SFC) that renders a collection of TabComponents.
 *
 * Tabs are lazy loaded so that @see VuescapeTable is rendered when using VirutalScroller.
 * If lazy loading is not used, the table will not render any rows. The consequence of lazy
 * loading is that the table is created and destroyed each time the tab is selected so
 * we need to reset the table state (in this case scroll position) each time the tab is selected.
 *
 * A tab may be deferred: it has no table, only an onSelectAction that loads its content (e.g. navigates
 * to the route that renders the report with that tab's table). The tab named by activeTabId is shown
 * initially, or else the first tab with a table.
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
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import { defineAsyncComponent } from 'vue'

import type { SelectChangeEvent } from 'primevue/select'
import { computed, inject, provide, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { TableTabsRowEndKey, VuescapeTableToolbarTargetKey } from './injectionKeys'
import { useRetainedField } from '../composables/useRetainedField'
import type { TableTabsProps } from '../models/componentProps/TableTabsProps'
import type { Action } from '../models/dynamic-ui/actions/Action'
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
const router = useRouter()

// What an ancestor puts at the end of the row of tabs, e.g. its page's Refresh button
const rowEnd = inject(TableTabsRowEndKey, undefined)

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

// Auto: if route.meta.retainQuery is true, this will sync to URL+store.
// If false, it just behaves like a normal local state ref.
const { value: activeTab } = useRetainedField<string>(queryKey, initialTabId)

// if (props.tabs.some((_) => _.id === initalTabId) === false) {
//   activeTab.value = initalTabId
// }
const selectedEntity = ref<string | null>(null)

const tableToInitialScrollPositionMap = new Map<string, number>()
props.tabs.forEach((tab) => {
  if (tab.table) {
    tableToInitialScrollPositionMap.set(tab.id, tab.table.payload?.initialScrollPosition ?? 0)
  }
})

function updateInitialScrollPosition(tabId: string, scrollPosition: number) {
  tableToInitialScrollPositionMap.set(tabId, scrollPosition)
}

function getInitialScrollPosition(tabId: string) {
  const result = tableToInitialScrollPositionMap.get(tabId) ?? 0
  return result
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
  const tabId = (event.target as Element | null)?.closest<HTMLElement>('[data-table-tab-id]')?.dataset
    .tableTabId
  const isTabWithTable =
    tabId !== undefined &&
    tabId !== activeTab.value &&
    !!props.tabs.find((tab) => tab.id === tabId)?.table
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

// New tabs with the same ID (e.g. a refresh, see PaneComponentRenderer) keep the selected tab, unless it's gone
watch(
  () => props.tabs,
  (tabs) => {
    if (!tabs.some((tab) => tab.id === activeTab.value)) {
      activeTab.value = getDefaultTabId(tabs)
    }
  },
)

watch(activeTab, async (tabId) => {
  const action = props.tabs.find((tab) => tab.id === tabId)?.onSelectAction
  if (action) {
    await performActionAsync(action)
  }
})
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
        <Tab v-for="tab in props.tabs" :key="tab.id" :value="tab.id" :data-table-tab-id="tab.id">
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
      <TabPanel v-for="tab in props.tabs" :key="tab.id" :value="tab.id">
        <VuescapeTable
          v-if="tab.table"
          v-bind="tab.table.payload"
          :id="tableKey(tab.id)"
          :initialScrollPosition="getInitialScrollPosition(tab.id)"
          @update:scrollPosition="updateInitialScrollPosition(tab.id, $event)"
          @ready="onTableReady(tab.id)"
        ></VuescapeTable>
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
