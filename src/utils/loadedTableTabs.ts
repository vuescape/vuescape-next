import type { ReportLayout } from '../models/dynamic-ui/ReportLayout'
import type { TableTab } from '../models/dynamic-ui/TableTab'
import type { TableTabsComponent } from '../models/dynamic-ui/pane-components/TableTabsComponent'

/** What a tab's load action got, as TableTabs uses it */
export interface LoadedTableTabs {
  /** The tab loaded, with its table, if the load got it */
  tab?: TableTab
  /** The label and badge of each tab the load gave one for */
  titles: Array<Pick<TableTab, 'id' | 'label' | 'badge'>>
}

/**
 * Reads what a tab's load action got. That is either the tab, with its table, or the report layouts of the page with
 * that tab shown, e.g. the same endpoint that gave the page its report. In the layouts, the tab set is found by its id
 * and gives the tab and every tab's label and badge, so a load also brings the other tabs' titles up to date (e.g.
 * their counts).
 *
 * @param content What the load action got.
 * @param tableTabsId The id of the tab set (TableTabsProps.id).
 * @param tabId The id of the tab loaded.
 * @returns The tab and the titles, or no tab when the content has neither the tab nor the tab set.
 */
export function readLoadedTableTabs(
  content: unknown,
  tableTabsId: string,
  tabId: string,
): LoadedTableTabs {
  if (Array.isArray(content)) {
    const tabs = findTableTabs(content as Array<ReportLayout>, tableTabsId)?.payload.tabs ?? []
    const result: LoadedTableTabs = {
      tab: tabs.find((tab) => tab.id === tabId),
      titles: tabs.map(({ id, label, badge }) => ({ id, label, badge })),
    }
    return result
  }

  if (content && typeof content === 'object') {
    const tab = content as TableTab
    const result: LoadedTableTabs = {
      tab,
      titles: [{ id: tabId, label: tab.label, badge: tab.badge }],
    }
    return result
  }

  return { titles: [] }
}

function findTableTabs(
  reportLayouts: Array<ReportLayout>,
  tableTabsId: string,
): TableTabsComponent | undefined {
  const components = reportLayouts.flatMap(
    (reportLayout) =>
      reportLayout?.content?.sections?.flatMap(
        (section) => section?.items?.flatMap((item) => item?.components ?? []) ?? [],
      ) ?? [],
  )

  const result = components.find(
    (component): component is TableTabsComponent =>
      component?.typeName === 'component.tableTabs' && component.payload?.id === tableTabsId,
  )
  return result
}
