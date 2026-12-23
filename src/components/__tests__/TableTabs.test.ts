import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import type { TableTabsProps } from '../../models/componentProps/TableTabsProps'
import type { LoadAction } from '../../models/dynamic-ui/actions/LoadAction'
import type { TableTab } from '../../models/dynamic-ui/TableTab'
import type { TableComponent } from '../../models/dynamic-ui/pane-components/TableComponent'
import { LinkTarget } from '../../reporting-domain/Link/LinkTarget'
import TableTabsComponent from '../TableTabs.vue'
import { LoadActionHandlerKey, TableTabsRowEndKey } from '../injectionKeys'
import { CROSS_FADE_CLASS } from '../../utils/crossFade'
import type { TableViewState } from '../../utils/tableViewState'
import { INITIAL_TABLE_VIEW_STATE } from '../../utils/tableViewState'

import Button from 'primevue/button'
import PrimeVue from 'primevue/config'

// __esModule lets defineAsyncComponent unwrap the default export of the mocked module. The stub shows where TableTabs
// tells the table to put its search and row count.
vi.mock('../VuescapeTable.vue', async () => {
  const { inject } = await import('vue')
  const { VuescapeTableToolbarTargetKey } = await import('../injectionKeys')
  return {
    __esModule: true,
    default: {
      name: 'VuescapeTableStub',
      props: ['initialViewState', 'initialScrollPosition'],
      emits: ['ready', 'update:viewState'],
      setup: () => ({ toolbarTarget: inject(VuescapeTableToolbarTargetKey, undefined) }),
      template: '<div class="vuescape-table-stub" :data-toolbar-target="toolbarTarget ?? \'\'" />'
    }
  }
})

const table = { typeName: 'component.table', payload: {} } as unknown as TableComponent

// Mock router setup
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: { template: '<div>Home</div>' } },
    { path: '/:pathMatch(.*)*', component: { template: '<div>Not Found</div>' } }
  ]
})

const primeVuePlugin: [any, any] = [
  PrimeVue,
  {
    ripple: false,
    // minimal locale so TabList can read aria labels safely
    locale: { aria: { next: 'Next', previous: 'Previous' } }
  }
]

// Stub ResizeObserver locally for this test file.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
class IntersectionObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (!(global as any).ResizeObserver) {
  ;(global as any).ResizeObserver = ResizeObserverStub
}
if (!(global as any).IntersectionObserver) {
  ;(global as any).IntersectionObserver = IntersectionObserverStub
}

const createWrapper = (props: TableTabsProps) => {
  const pinia = createTestingPinia({ createSpy: vi.fn })
  setActivePinia(pinia)
  return mount(TableTabsComponent, {
    props,
    global: {
      plugins: [primeVuePlugin, router, pinia],
      stubs: { transition: false, 'transition-group': false }
    }
  })
}

// NOTE: This mocks PrimeVue's internal layout calc to avoid test flakiness.
// e.g. getOuterWidth can be called async after test is completed giving a reference error.
// Be aware: tightly coupled to PrimeVue v4.3 implementation details.
// If tabs break after upgrade, re-evaluate this.
vi.mock('@primeuix/utils/src/dom/methods/getOuterWidth', () => ({
  getOuterWidth: () => 100 // or a reasonable fixed value
}))

// Mock HTMLElement methods that might be called asynchronously
Object.defineProperty(global, 'HTMLElement', {
  value: class HTMLElement {
    getBoundingClientRect() {
      return {
        width: 100,
        height: 100,
        top: 0,
        left: 0,
        bottom: 100,
        right: 100,
        x: 0,
        y: 0
      }
    }
    getClientRects() {
      return [this.getBoundingClientRect()]
    }
    offsetWidth = 100
    offsetHeight = 100
    scrollWidth = 100
    scrollHeight = 100
  },
  writable: true
})

describe('TableTabsComponent', () => {
  let wrapper: any

  afterEach(async () => {
    // Clear any pending timers to prevent async operations from running after test completion
    vi.clearAllTimers()
    
    // Properly unmount the component to clean up any async operations
    if (wrapper) {
      await wrapper.unmount()
      wrapper = null
    }
  })

  it('renders the correct label on each tab button', async () => {
    const props: TableTabsProps = {
      id: 'testTabSet',
      tabs: [
        { id: 'tab1', label: 'Tab One', table: undefined },
        { id: 'tab2', label: 'Tab Two', table: undefined },
        { id: 'tab3', label: 'Tab Three', table: undefined }
      ]
    }

    wrapper = createWrapper(props)
    await flushPromises()
    await nextTick()

    // Find all tab buttons
    const tabButtons = wrapper.findAll('button.p-tab')
    expect(tabButtons.length).toBe(props.tabs.length)

    // Check that each button text matches the corresponding label.
    props.tabs.forEach((tab, index) => {
      expect(tabButtons[index].text()).toBe(tab.label)
    })
  })

  it('sets aria-selected="true" on the active tab and "false" on others', async () => {
    const props: TableTabsProps = {
      id: 'testTabSet',
      tabs: [
        { id: 'tab1', label: 'Tab One', table: undefined },
        { id: 'tab2', label: 'Tab Two', table: undefined }
      ]
    }

    wrapper = createWrapper(props)
    await flushPromises()
    await nextTick()

    const tabButtons = wrapper.findAll('button.p-tab')

    expect(tabButtons[0].attributes('aria-selected')).toBe('true')
    expect(tabButtons[1].attributes('aria-selected')).toBe('false')

    // Click on the second tab
    await tabButtons[1].trigger('click')

    // Verify aria-selected updates correctly
    expect(tabButtons[0].attributes('aria-selected')).toBe('false')
    expect(tabButtons[1].attributes('aria-selected')).toBe('true')
  })

  it('only displays the active tab panel', async () => {
    const props: TableTabsProps = {
      id: 'testTabSet',
      tabs: [
        { id: 'tab1', label: 'Tab One', table: undefined },
        { id: 'tab2', label: 'Tab Two', table: undefined },
        { id: 'tab3', label: 'Tab Three', table: undefined }
      ]
    }

    wrapper = createWrapper(props)
    await flushPromises()
    await nextTick()

    const tabPanels1 = wrapper.findAll('.p-tabpanel')
    expect(tabPanels1.length).toBe(1)
    expect(tabPanels1[0].html()).toContain('tab_tab1')

    // Click on the second tab
    const tabButtons = wrapper.findAll('button.p-tab')
    await tabButtons[1].trigger('click')

    // Verify the second panel is visible
    const tabPanels2 = wrapper.findAll('.p-tabpanel')
    expect(tabPanels2.length).toBe(1)
    expect(tabPanels2[0].html()).toContain('tab_tab2')
  })

  it('associates tabs and panels correctly using aria-controls and id', async () => {
    const props: TableTabsProps = {
      id: 'testTabSet',
      tabs: [
        { id: 'tab1', label: 'Tab One', table: undefined },
        { id: 'tab2', label: 'Tab Two', table: undefined }
      ]
    }

    wrapper = createWrapper(props)
    await flushPromises()
    await nextTick()

    const tabButtons = wrapper.findAll('button.p-tab')
    const tabPanels = wrapper.findAll('.p-tabpanel')

    // Check the association between aria-controls and id
    expect(tabButtons[0].attributes('aria-controls')).toContain('tabpanel_' + props.tabs[0].id)
    expect(tabPanels[0].attributes('id')).toContain('tabpanel_' + props.tabs[0].id)
  })

  it('renders nothing when tabs array is empty', async () => {
    const props: TableTabsProps = { id: 'testTabSet', tabs: [] }
    wrapper = createWrapper(props)
    await nextTick()

    expect(wrapper.findAll('button.p-tab').length).toBe(0)
    expect(wrapper.findAll('.p-tabpanel').length).toBe(0)
  })

  it('updates rendered tabs when props change', async () => {
    const props: TableTabsProps = {
      id: 'testTabSet',
      tabs: [{ id: 'tab1', label: 'Tab One', table: undefined }]
    }

    wrapper = createWrapper(props)
    await flushPromises()
    await nextTick()

    // Initially, no tabs are rendered (tabs are hidden when there's only 1)
    expect(wrapper.findAll('button.p-tab').length).toBe(0)

    // Update props to add a new tab
    await wrapper.setProps({
      tabs: [
        { id: 'tab1', label: 'Tab One', table: undefined },
        { id: 'tab2', label: 'Tab Two', table: undefined }
      ]
    })

    await flushPromises()
    await nextTick()

    // Verify two tabs are now rendered
    expect(wrapper.findAll('button.p-tab').length).toBe(2)
  })

  it('renders tabs when there are exactly 2 tabs', async () => {
    const props: TableTabsProps = {
      id: 'testTabSet',
      tabs: [
        { id: 'tab1', label: 'First Tab', table: undefined },
        { id: 'tab2', label: 'Second Tab', table: undefined }
      ]
    }

    wrapper = createWrapper(props)
    await flushPromises()
    await nextTick()

    // With 2 tabs, tabs should be rendered
    const tabButtons = wrapper.findAll('button.p-tab')
    expect(tabButtons.length).toBe(2)

    // Verify labels are correct
    expect(tabButtons[0].text()).toBe('First Tab')
    expect(tabButtons[1].text()).toBe('Second Tab')

    // Verify the first tab is active by default
    expect(tabButtons[0].attributes('aria-selected')).toBe('true')
    expect(tabButtons[1].attributes('aria-selected')).toBe('false')

    // Click on the second tab
    await tabButtons[1].trigger('click')
    await nextTick()

    // Verify the second tab is now active
    expect(tabButtons[0].attributes('aria-selected')).toBe('false')
    expect(tabButtons[1].attributes('aria-selected')).toBe('true')
  })

  describe("the table's search and row count", () => {
    const tableTab = (id: string) => ({ id, label: `Tab ${id}`, table })

    it('go in the row of tabs, after the tabs', async () => {
      // Act
      wrapper = createWrapper({ id: 'testTabSet', tabs: [tableTab('tab1'), tableTab('tab2')] })
      await flushPromises()

      // Assert
      const toolbarTarget = wrapper.find('.vuescape-table-stub').attributes('data-toolbar-target')
      expect(toolbarTarget).toMatch(/^#.+/)
      const targetElement = wrapper.find(toolbarTarget)
      expect(targetElement.exists()).toBe(true)
      expect(targetElement.element.previousElementSibling?.classList.contains('p-tablist')).toBe(
        true
      )
    })

    it('stay above the table when there is no row of tabs', async () => {
      // Act
      wrapper = createWrapper({ id: 'testTabSet', tabs: [tableTab('tab1')] })
      await flushPromises()

      // Assert
      expect(wrapper.find('.p-tablist').exists()).toBe(false)
      expect(wrapper.find('.vuescape-table-stub').attributes('data-toolbar-target')).toBe('')
    })

    it('are followed by what an ancestor puts at the end of the row, even for one tab', async () => {
      // Arrange
      const RowEnd = { template: '<button class="row-end">Refresh</button>' }

      // Act
      wrapper = mount(TableTabsComponent, {
        props: { id: 'testTabSet', tabs: [tableTab('tab1')] },
        global: {
          plugins: [primeVuePlugin, router, createTestingPinia({ createSpy: vi.fn })],
          provide: { [TableTabsRowEndKey as symbol]: RowEnd }
        }
      })
      await flushPromises()

      // Assert
      const toolbarTarget = wrapper.find('.vuescape-table-stub').attributes('data-toolbar-target')
      expect(wrapper.find('.p-tablist').exists()).toBe(true)
      const afterTarget = wrapper.find(toolbarTarget).element.nextElementSibling
      expect(afterTarget?.classList.contains('row-end')).toBe(true)
    })
  })

  describe('active tab', () => {
    const tableTab = (id: string) => ({ id, label: `Tab ${id}`, table })

    it('initially selects the tab named by activeTabId', async () => {
      // Arrange
      const props: TableTabsProps = {
        id: 'testTabSet',
        tabs: [tableTab('tab1'), tableTab('tab2'), tableTab('tab3')],
        activeTabId: 'tab3'
      }

      // Act
      wrapper = createWrapper(props)
      await flushPromises()
      await nextTick()

      // Assert
      const selected = wrapper
        .findAll('button.p-tab')
        .map((button: any) => button.attributes('aria-selected'))
      expect(selected).toEqual(['false', 'false', 'true'])
    })

    it('falls back to the first tab with a table when activeTabId matches no tab', async () => {
      // Arrange
      const props: TableTabsProps = {
        id: 'testTabSet',
        tabs: [tableTab('tab1'), tableTab('tab2')],
        activeTabId: 'missing'
      }

      // Act
      wrapper = createWrapper(props)
      await flushPromises()
      await nextTick()

      // Assert
      const selected = wrapper
        .findAll('button.p-tab')
        .map((button: any) => button.attributes('aria-selected'))
      expect(selected).toEqual(['true', 'false'])
    })

    it('keeps the selected tab when new tabs arrive, e.g. a refresh', async () => {
      // Arrange
      wrapper = createWrapper({ id: 'testTabSet', tabs: [tableTab('tab1'), tableTab('tab2')] })
      await flushPromises()
      await wrapper.findAll('button.p-tab')[1].trigger('click')
      await flushPromises()

      // Act
      await wrapper.setProps({ tabs: [tableTab('tab1'), tableTab('tab2'), tableTab('tab3')] })
      await flushPromises()

      // Assert
      const selected = wrapper
        .findAll('button.p-tab')
        .map((button: any) => button.attributes('aria-selected'))
      expect(selected).toEqual(['false', 'true', 'false'])
    })

    it('selects the default tab when new tabs no longer have the selected one', async () => {
      // Arrange
      wrapper = createWrapper({ id: 'testTabSet', tabs: [tableTab('tab1'), tableTab('tab2')] })
      await flushPromises()
      await wrapper.findAll('button.p-tab')[1].trigger('click')
      await flushPromises()

      // Act
      await wrapper.setProps({ tabs: [tableTab('tab1'), tableTab('tab3')] })
      await flushPromises()

      // Assert
      const selected = wrapper
        .findAll('button.p-tab')
        .map((button: any) => button.attributes('aria-selected'))
      expect(selected).toEqual(['true', 'false'])
    })
  })

  describe('badges', () => {
    it("shows a tab's badge after its label, in its severity", async () => {
      // Arrange
      const props: TableTabsProps = {
        id: 'testTabSet',
        tabs: [
          { id: 'tab1', label: 'Parsing', table, badge: { text: '12', severity: 'warn' } },
          { id: 'tab2', label: 'Mapping', table }
        ]
      }

      // Act
      wrapper = createWrapper(props)
      await flushPromises()
      await nextTick()

      // Assert
      const tabButtons = wrapper.findAll('button.p-tab')
      const badge = tabButtons[0].find('.p-badge')
      expect(badge.text()).toBe('12')
      expect(badge.classes()).toContain('p-badge-warn')
      expect(tabButtons[0].text()).toBe('Parsing 12')
      expect(tabButtons[1].find('.p-badge').exists()).toBe(false)
    })

    it.each([undefined, null, 'none' as const])(
      'shows a badge with severity %s in contrast',
      async (severity) => {
        // Arrange
        const props: TableTabsProps = {
          id: 'testTabSet',
          tabs: [
            { id: 'tab1', label: 'Parsing', table, badge: { text: '3', severity } },
            { id: 'tab2', label: 'Mapping', table }
          ]
        }

        // Act
        wrapper = createWrapper(props)
        await flushPromises()
        await nextTick()

        // Assert
        expect(wrapper.find('.p-badge').classes()).toContain('p-badge-contrast')
      }
    )

    it("updates a tab's badge when new tabs arrive, e.g. a refresh", async () => {
      // Arrange
      const tabs = (count: string) => [
        { id: 'tab1', label: 'Parsing', table, badge: { text: count } },
        { id: 'tab2', label: 'Mapping', table }
      ]
      wrapper = createWrapper({ id: 'testTabSet', tabs: tabs('12') })
      await flushPromises()

      // Act
      await wrapper.setProps({ tabs: tabs('11') })
      await flushPromises()

      // Assert
      expect(wrapper.find('.p-badge').text()).toBe('11')
    })
  })

  describe('deferred tabs', () => {
    const deferredTab = (id: string) => ({
      id,
      label: `Deferred ${id}`,
      onSelectAction: {
        typeName: 'action.navigate' as const,
        payload: { url: `/report/${id}`, target: LinkTarget.CurrentWindow }
      }
    })

    it('initially selects the first tab that has a table', async () => {
      // Arrange
      const props: TableTabsProps = {
        id: 'testTabSet',
        tabs: [deferredTab('tab1'), { id: 'tab2', label: 'Loaded', table }]
      }

      // Act
      wrapper = createWrapper(props)
      await flushPromises()
      await nextTick()

      // Assert
      const tabButtons = wrapper.findAll('button.p-tab')
      expect(tabButtons[0].attributes('aria-selected')).toBe('false')
      expect(tabButtons[1].attributes('aria-selected')).toBe('true')
      expect(wrapper.find('.vuescape-table-stub').exists()).toBe(true)
    })

    it('performs the onSelectAction of a deferred tab when it is selected', async () => {
      // Arrange
      const pushSpy = vi.spyOn(router, 'push')
      const props: TableTabsProps = {
        id: 'testTabSet',
        tabs: [{ id: 'tab1', label: 'Loaded', table }, deferredTab('tab2')]
      }
      wrapper = createWrapper(props)
      await flushPromises()
      await nextTick()
      expect(pushSpy).not.toHaveBeenCalled()

      // Act
      await wrapper.findAll('button.p-tab')[1].trigger('click')
      await flushPromises()

      // Assert
      expect(pushSpy).toHaveBeenCalledWith('/report/tab2')
      expect(wrapper.text()).not.toContain('No Results Found')
      pushSpy.mockRestore()
    })

    describe('that load in place', () => {
      const loadTab = (id: string): TableTab => ({
        id,
        label: `To load ${id}`,
        onSelectAction: { typeName: 'action.load', payload: { url: `https://api/tab?tab=${id}` } },
      })
      const loadedTable = (id: string) =>
        ({ typeName: 'component.table', payload: { id: `table-${id}` } }) as unknown as TableComponent

      // Resolves each load when the test says, with the tab and its table unless told otherwise
      function createLoader() {
        const pending: Array<{ action: LoadAction; resolve: (content: unknown) => void }> = []
        const handler = vi.fn(
          (action: LoadAction) =>
            new Promise<unknown>((resolve) => pending.push({ action, resolve })),
        )
        // The content is the tab, unless told otherwise (e.g. the page's report layouts)
        async function resolveNext(content?: unknown) {
          const { action, resolve } = pending.shift()!
          const id = new URL(action.payload.url).searchParams.get('tab')!
          resolve(
            content === undefined ? { id, label: `Loaded ${id}`, table: loadedTable(id) } : content,
          )
          await flushPromises()
        }
        return { handler, resolveNext }
      }

      function mountWithLoader(props: TableTabsProps, handler: ReturnType<typeof createLoader>['handler']) {
        const pinia = createTestingPinia({ createSpy: vi.fn })
        setActivePinia(pinia)
        return mount(TableTabsComponent, {
          props,
          global: {
            plugins: [primeVuePlugin, router, pinia],
            provide: { [LoadActionHandlerKey as symbol]: handler },
          },
        })
      }

      function findTables() {
        return wrapper.findAllComponents({ name: 'VuescapeTableStub' })
      }

      async function selectTab(index: number) {
        await wrapper.findAll('button.p-tab')[index].trigger('click')
        await flushPromises()
      }

      it("should load a tab's table every time it is selected, with a spinner meanwhile", async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [{ id: 'tab1', label: 'Loaded', table }, loadTab('tab2')] },
          handler,
        )
        await flushPromises()

        // Act
        await selectTab(1)

        // Assert
        expect(handler).toHaveBeenCalledWith(loadTab('tab2').onSelectAction)
        expect(wrapper.find('img[alt="Loading"]').exists()).toBe(true)
        expect(findTables()).toHaveLength(0)

        // Act
        await resolveNext()

        // Assert
        expect(findTables()[0].attributes('id')).toBe('testTabSet::tab2::')
        expect(wrapper.find('img[alt="Loading"]').exists()).toBe(false)
        expect(wrapper.findAll('button.p-tab')[1].text()).toBe('Loaded tab2')

        // Act
        await selectTab(0)
        await selectTab(1)

        // Assert
        expect(handler).toHaveBeenCalledTimes(2)
        expect(wrapper.find('img[alt="Loading"]').exists()).toBe(true)
        expect(findTables()).toHaveLength(0)
        // The label it last loaded with, not the one the tabs came with
        expect(wrapper.findAll('button.p-tab')[1].text()).toBe('Loaded tab2')

        // Act
        await resolveNext()

        // Assert
        expect(findTables()).toHaveLength(1)
      })

      it("should update every tab's label when the load gets the page's report layouts", async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          {
            id: 'testTabSet',
            tabs: [
              { ...loadTab('tab1'), label: 'Tab 1 (1)', table },
              { ...loadTab('tab2'), label: 'Tab 2 (2)' },
            ],
          },
          handler,
        )
        await flushPromises()

        const reportLayouts = [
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
                        {
                          typeName: 'component.tableTabs',
                          payload: {
                            id: 'testTabSet',
                            tabs: [
                              { ...loadTab('tab1'), label: 'Tab 1 (5)' },
                              {
                                ...loadTab('tab2'),
                                label: 'Tab 2 (3)',
                                table: loadedTable('tab2'),
                              },
                            ],
                            activeTabId: 'tab2',
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          },
        ]

        // Act
        await selectTab(1)
        await resolveNext(reportLayouts)

        // Assert
        expect(findTables()[0].attributes('id')).toBe('testTabSet::tab2::')
        expect(wrapper.findAll('button.p-tab').map((button) => button.text())).toEqual([
          'Tab 1 (5)',
          'Tab 2 (3)',
        ])
      })

      it("should fail the load when the page's report layouts don't have the tab set", async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [{ id: 'tab1', label: 'Loaded', table }, loadTab('tab2')] },
          handler,
        )
        await flushPromises()

        // Act
        await selectTab(1)
        await resolveNext([{ id: 'report', content: { id: 'report', sections: [] } }])

        // Assert
        expect(findTables()).toHaveLength(0)
        expect(wrapper.text()).toContain('Try again')
      })

      it('should show the table a tab came with at first, and load it when the user comes back', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [{ ...loadTab('tab1'), table }, loadTab('tab2')] },
          handler,
        )
        await flushPromises()
        expect(findTables()).toHaveLength(1)
        expect(handler).not.toHaveBeenCalled()

        // Act
        await selectTab(1)
        await resolveNext()
        await selectTab(0)

        // Assert
        expect(handler).toHaveBeenLastCalledWith(loadTab('tab1').onSelectAction)
        expect(findTables()).toHaveLength(0)
      })

      it('should drop the load of a tab the user left, even when they come back to it', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [{ ...loadTab('tab1'), table }, loadTab('tab2')] },
          handler,
        )
        await flushPromises()
        await selectTab(1)
        await selectTab(0)
        await selectTab(1)

        // Act
        await resolveNext({ id: 'tab2', label: 'Overtaken', table: loadedTable('tab2') })
        await resolveNext()

        // Assert
        expect(wrapper.text()).not.toContain('Overtaken')
        expect(findTables()).toHaveLength(0)

        // Act
        await resolveNext()

        // Assert
        expect(findTables()[0].attributes('id')).toBe('testTabSet::tab2::')
      })

      it('should load the tab shown first when it is deferred, e.g. the tab a link names', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()

        // Act
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [loadTab('tab1'), loadTab('tab2')], activeTabId: 'tab2' },
          handler,
        )
        await flushPromises()
        await resolveNext()

        // Assert
        expect(handler).toHaveBeenCalledTimes(1)
        expect(handler).toHaveBeenCalledWith(loadTab('tab2').onSelectAction)
        expect(findTables()).toHaveLength(1)
      })

      it('should offer to try again when the tab could not be loaded', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader({ id: 'testTabSet', tabs: [loadTab('tab1')] }, handler)
        await flushPromises()

        // Act
        await resolveNext(null)

        // Assert
        expect(wrapper.text()).toContain('This tab could not be loaded.')

        // Act
        await wrapper.findComponent(Button).trigger('click')
        await resolveNext()

        // Assert
        expect(handler).toHaveBeenCalledTimes(2)
        expect(wrapper.text()).not.toContain('This tab could not be loaded.')
        expect(findTables()).toHaveLength(1)
      })

      it('should load the tabs again when new tabs arrive, e.g. a refresh, and start them at the top', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        const tabs = [loadTab('tab1'), loadTab('tab2')]
        wrapper = mountWithLoader({ id: 'testTabSet', tabs }, handler)
        await flushPromises()
        await resolveNext()
        findTables()[0].vm.$emit('update:scrollPosition', 480)
        await selectTab(1)
        await resolveNext()

        // Act
        await wrapper.setProps({ tabs: [loadTab('tab1'), loadTab('tab2')] })
        await flushPromises()

        // Assert
        expect(handler).toHaveBeenCalledTimes(3)
        expect(findTables()).toHaveLength(0)

        // Act
        await resolveNext()
        await selectTab(0)

        // Assert
        expect(handler).toHaveBeenCalledTimes(4)
        await resolveNext()
        expect(findTables()[0].props('initialScrollPosition')).toBe(0)
      })

      it('should start a tab that loads again at the top, with its search, filters and sort', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          {
            id: 'testTabSet',
            tabs: [loadTab('tab1'), { id: 'tab2', label: 'Loaded', table }],
            activeTabId: 'tab1',
          },
          handler,
        )
        await flushPromises()
        await resolveNext()
        const viewState: TableViewState = { ...INITIAL_TABLE_VIEW_STATE, search: 'steel' }
        findTables()[0].vm.$emit('update:scrollPosition', 480)
        findTables()[0].vm.$emit('update:viewState', viewState)

        // Act
        await selectTab(1)
        await selectTab(0)
        await resolveNext()

        // Assert
        expect(findTables()[0].props('initialScrollPosition')).toBe(0)
        expect(findTables()[0].props('initialViewState')).toEqual(viewState)
      })

      it('should drop a load that new tabs overtook', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [loadTab('tab1'), loadTab('tab2')] },
          handler,
        )
        await flushPromises()

        // Act
        await wrapper.setProps({ tabs: [{ id: 'tab1', label: 'Refreshed', table }, loadTab('tab2')] })
        await resolveNext()

        // Assert
        expect(wrapper.findAll('button.p-tab')[0].text()).toBe('Refreshed')
      })

      it('should keep the shown table in place when new tabs come with it, e.g. a refresh', async () => {
        // Arrange
        const { handler } = createLoader()
        const tabs = () => [{ ...loadTab('tab1'), table: loadedTable('tab1') }, loadTab('tab2')]
        wrapper = mountWithLoader({ id: 'testTabSet', tabs: tabs() }, handler)
        await flushPromises()
        const element = findTables()[0].element

        // Act
        await wrapper.setProps({ tabs: tabs() })
        await flushPromises()

        // Assert
        expect(findTables()[0].element).toBe(element)
        expect(handler).not.toHaveBeenCalled()
      })

      it('should load once the tab shown when new tabs no longer have the selected one', async () => {
        // Arrange
        const { handler, resolveNext } = createLoader()
        wrapper = mountWithLoader(
          { id: 'testTabSet', tabs: [{ ...loadTab('tab1'), table }, loadTab('tab2')] },
          handler,
        )
        await flushPromises()

        // Act
        await wrapper.setProps({ tabs: [loadTab('tab2')] })
        await resolveNext()

        // Assert
        expect(handler).toHaveBeenCalledTimes(1)
        expect(findTables()).toHaveLength(1)
      })
    })
  })
  describe('switching to a tab with a table', () => {
    const tableTabs: TableTabsProps = {
      id: 'testTabSet',
      tabs: [
        { id: 'tab1', label: 'Tab One', table },
        { id: 'tab2', label: 'Tab Two', table }
      ]
    }

    // A stand-in for the browser's view transitions: runs the update at once, and records when it's done
    function stubViewTransitions() {
      const updates: Array<{ isDone: boolean }> = []
      const startViewTransition = vi.fn((update: () => Promise<void>) => {
        const record = { isDone: false }
        updates.push(record)
        const finished = update().then(() => {
          record.isDone = true
        })
        return { finished } as unknown as ViewTransition
      })
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        value: startViewTransition
      })
      return { startViewTransition, updates }
    }

    function stubReducedMotion(prefersReducedMotion: boolean) {
      vi.stubGlobal('matchMedia', () => ({ matches: prefersReducedMotion }))
    }

    function isSelected(tabIndex: number) {
      return wrapper.findAll('button.p-tab')[tabIndex].attributes('aria-selected') === 'true'
    }

    afterEach(() => {
      delete (document as Partial<Document>).startViewTransition
      vi.unstubAllGlobals()
      document.documentElement.classList.remove(CROSS_FADE_CLASS)
    })

    it('cross-fades to it as soon as its table is ready', async () => {
      // Arrange
      const { startViewTransition, updates } = stubViewTransitions()
      stubReducedMotion(false)
      wrapper = createWrapper(tableTabs)
      await flushPromises()

      // Act
      await wrapper.findAll('button.p-tab')[1].trigger('click')
      await flushPromises()
      const isDoneBeforeReady = updates[0].isDone
      wrapper.findComponent({ name: 'VuescapeTableStub' }).vm.$emit('ready')
      await flushPromises()

      // Assert
      expect(startViewTransition).toHaveBeenCalledTimes(1)
      expect(isSelected(1)).toBe(true)
      expect(isDoneBeforeReady).toBe(false)
      expect(updates[0].isDone).toBe(true)
    })

    it('switches at once when the user prefers reduced motion', async () => {
      // Arrange
      const { startViewTransition } = stubViewTransitions()
      stubReducedMotion(true)
      wrapper = createWrapper(tableTabs)
      await flushPromises()

      // Act
      await wrapper.findAll('button.p-tab')[1].trigger('click')

      // Assert
      expect(startViewTransition).not.toHaveBeenCalled()
      expect(isSelected(1)).toBe(true)
    })

    it('switches at once to a tab that loads its content, e.g. a deferred tab', async () => {
      // Arrange
      const { startViewTransition } = stubViewTransitions()
      stubReducedMotion(false)
      wrapper = createWrapper({
        id: 'testTabSet',
        tabs: [
          { id: 'tab1', label: 'Tab One', table },
          { id: 'tab2', label: 'Tab Two' }
        ]
      })
      await flushPromises()

      // Act
      await wrapper.findAll('button.p-tab')[1].trigger('click')

      // Assert
      expect(startViewTransition).not.toHaveBeenCalled()
      expect(isSelected(1)).toBe(true)
    })
  })

  describe("each tab's table state", () => {
    const filterTable = {
      typeName: 'component.table',
      payload: {
        id: 'queue',
        columns: [{ id: 'status', isFilterable: true, filterMode: 'category' }],
      },
    } as unknown as TableComponent
    const tabs = [
      { id: 'tab1', label: 'Tab one', table: filterTable },
      { id: 'tab2', label: 'Tab two', table: filterTable },
    ]
    const viewState: TableViewState = {
      search: '',
      columnIdToFilterMap: { status: { mode: 'category', values: ['Failed'] } },
      sort: { columnId: 'status', order: -1 },
    }

    function findTable() {
      return wrapper.findComponent({ name: 'VuescapeTableStub' })
    }

    async function selectTab(index: number) {
      await wrapper.findAll('button.p-tab')[index].trigger('click')
      await flushPromises()
    }

    function mountWithRouter(tabRouter: ReturnType<typeof createRouter>) {
      return mount(TableTabsComponent, {
        props: { id: 'testTabSet', tabs },
        global: { plugins: [primeVuePlugin, tabRouter, createTestingPinia({ createSpy: vi.fn })] },
      })
    }

    function createQueueRouter() {
      return createRouter({
        history: createMemoryHistory(),
        routes: [
          {
            path: '/queue',
            component: { template: '<div />' },
            meta: { retain: { scope: () => 'queue', tableState: true } },
          },
        ],
      })
    }

    it('should leave the first tab shown to start from the query, and start a new tab afresh', async () => {
      // Act
      wrapper = createWrapper({ id: 'testTabSet', tabs })
      await flushPromises()

      // Assert
      expect(findTable().props('initialViewState')).toBeUndefined()

      // Act
      await selectTab(1)

      // Assert
      expect(findTable().props('initialViewState')).toBe(INITIAL_TABLE_VIEW_STATE)
    })

    it("should give a tab's table back its state when the tab shows again", async () => {
      // Arrange
      wrapper = createWrapper({ id: 'testTabSet', tabs })
      await flushPromises()
      findTable().vm.$emit('update:viewState', viewState)

      // Act
      await selectTab(1)
      await selectTab(0)

      // Assert
      expect(findTable().props('initialViewState')).toEqual(viewState)
    })

    it("should take the tab left's table state out of the query, as the tab shown puts in its own", async () => {
      // Arrange
      const queueRouter = createQueueRouter()
      await queueRouter.push('/queue?tab=tab1&status=Failed&sort=-status&other=kept')
      wrapper = mountWithRouter(queueRouter)
      await flushPromises()

      // Act
      await selectTab(1)

      // Assert
      expect(queueRouter.currentRoute.value.query).toEqual({ tab: 'tab2', other: 'kept' })
    })

    it('should show the default tab when the query names a tab the tabs no longer have', async () => {
      // Arrange
      const queueRouter = createQueueRouter()
      await queueRouter.push('/queue?tab=removed')

      // Act
      wrapper = mountWithRouter(queueRouter)
      await flushPromises()

      // Assert
      const selected = wrapper
        .findAll('button.p-tab')
        .map((button: any) => button.attributes('aria-selected'))
      expect(selected).toEqual(['true', 'false'])
      expect(queueRouter.currentRoute.value.query).toEqual({ tab: 'tab1' })
    })
  })
})
