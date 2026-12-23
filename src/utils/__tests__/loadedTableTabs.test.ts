import { describe, expect, it } from 'vitest'

import type { ReportLayout } from '../../models/dynamic-ui/ReportLayout'
import type { TableTab } from '../../models/dynamic-ui/TableTab'
import type { TableComponent } from '../../models/dynamic-ui/pane-components/TableComponent'
import { readLoadedTableTabs } from '../loadedTableTabs'

const table = { typeName: 'component.table', payload: { id: 'table' } } as unknown as TableComponent

function reportLayouts(tableTabsId: string, tabs: Array<TableTab>): Array<ReportLayout> {
  return [
    {
      id: 'report',
      content: {
        id: 'report',
        sections: [
          {
            id: 'section',
            items: [
              {
                components: [
                  { typeName: 'component.text', payload: { id: 'heading', text: 'Heading' } },
                ],
              },
              {
                components: [
                  { typeName: 'component.tableTabs', payload: { id: tableTabsId, tabs } },
                ],
              },
            ],
          },
        ],
      },
    },
  ] as Array<ReportLayout>
}

describe('readLoadedTableTabs', () => {
  it('should read the tab and its own title when the load got the tab', () => {
    // Arrange
    const tab: TableTab = { id: 'tab2', label: 'Tab 2 (3)', badge: { text: '3' }, table }

    // Act
    const actual = readLoadedTableTabs(tab, 'tabs', 'tab2')

    // Assert
    expect(actual).toEqual({
      tab,
      titles: [{ id: 'tab2', label: 'Tab 2 (3)', badge: { text: '3' } }],
    })
  })

  it("should read the tab and every tab's title from the tab set with its id when the load got report layouts", () => {
    // Arrange
    const tab1: TableTab = { id: 'tab1', label: 'Tab 1 (5)' }
    const tab2: TableTab = { id: 'tab2', label: 'Tab 2 (3)', table }

    // Act
    const actual = readLoadedTableTabs(reportLayouts('tabs', [tab1, tab2]), 'tabs', 'tab2')

    // Assert
    expect(actual).toEqual({
      tab: tab2,
      titles: [
        { id: 'tab1', label: 'Tab 1 (5)', badge: undefined },
        { id: 'tab2', label: 'Tab 2 (3)', badge: undefined },
      ],
    })
  })

  it('should read no tab when the report layouts have no tab set with its id', () => {
    // Act
    const actual = readLoadedTableTabs(
      reportLayouts('other', [{ id: 'tab2', label: 'Tab 2', table }]),
      'tabs',
      'tab2',
    )

    // Assert
    expect(actual).toEqual({ tab: undefined, titles: [] })
  })

  it('should read no tab when the load got nothing', () => {
    // Act
    const actual = readLoadedTableTabs(null, 'tabs', 'tab2')

    // Assert
    expect(actual).toEqual({ titles: [] })
  })
})
