import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { TableColumn } from '../../models/dynamic-ui/TableColumn'
import type { ColumnFilter } from '../../utils/tableFilter'
import { FILTER_TEXT_DELAY_MS } from '../../utils/tableFilter'
import TableColumnFilter from '../TableColumnFilter.vue'

describe('TableColumnFilter', () => {
  /** Where the filter's table would scroll */
  function createScrollParent() {
    const scrollParent = document.createElement('div')
    scrollParent.className = 'scroll-parent'
    scrollParent.style.overflow = 'auto'
    document.body.appendChild(scrollParent)
    return scrollParent
  }

  describe('a pick list', () => {
    const column: TableColumn = { id: 'status', isFilterable: true, filterMode: 'category' }

    afterEach(() => {
      vi.useRealTimers()
      document.body.innerHTML = ''
    })

    async function mountPickList(
      props: Partial<InstanceType<typeof TableColumnFilter>['$props']> = {},
    ) {
      const wrapper = mount(TableColumnFilter, {
        props: {
          column,
          label: 'Status',
          options: ['Abandoned', 'Parsed'],
          filter: undefined,
          ...props,
        },
        attachTo: document.body,
        global: { plugins: [PrimeVue] },
      })
      const multiSelect = wrapper.findComponent({ name: 'MultiSelect' })
      await multiSelect.trigger('click')
      await nextTick()
      return { wrapper, multiSelect }
    }

    it('should filter by the value picked, and stay open for more picks', async () => {
      // Arrange
      const { wrapper, multiSelect } = await mountPickList()
      const options = document.body.querySelectorAll<HTMLElement>('.p-multiselect-option')
      const parsedOption = [...options].find((option) => option.textContent?.trim() === 'Parsed')

      // Act
      parsedOption!.click()
      await nextTick()

      // Assert
      expect(wrapper.emitted('update:filter')).toEqual([[{ mode: 'category', values: ['Parsed'] }]])
      expect((multiSelect.vm as unknown as { overlayVisible: boolean }).overlayVisible).toBe(true)
      wrapper.unmount()
    })

    it('should stay open when a pick scrolls the table, by leaving fewer rows', async () => {
      // Arrange
      vi.useFakeTimers()
      const wrapper = mount(TableColumnFilter, {
        props: { column, label: 'Status', options: ['Abandoned', 'Parsed'], filter: undefined },
        attachTo: createScrollParent(),
        // PrimeVue listens for scrolls once the list's transition ends
        global: { plugins: [PrimeVue], stubs: { transition: false } },
      })
      await nextTick()
      const multiSelect = wrapper.findComponent({ name: 'MultiSelect' })
      await multiSelect.trigger('click')
      await vi.advanceTimersByTimeAsync(1000)

      // Act
      document.body.querySelector<HTMLElement>('.p-multiselect-option')!.click()
      wrapper.element.closest('.scroll-parent')!.dispatchEvent(new Event('scroll'))
      await vi.advanceTimersByTimeAsync(1000)

      // Assert
      expect(wrapper.emitted('update:filter')).toHaveLength(1)
      expect((multiSelect.vm as unknown as { overlayVisible: boolean }).overlayVisible).toBe(true)
      wrapper.unmount()
    })

    it('should mark a chosen value that no row has now, so the user sees why rows are left out', async () => {
      // Act
      const { wrapper } = await mountPickList({
        options: ['Abandoned', 'Parsed', 'Unmapped Lines'],
        absentOptions: ['Unmapped Lines'],
        filter: { mode: 'category', values: ['Unmapped Lines'] },
      })

      // Assert
      const options = [...document.body.querySelectorAll<HTMLElement>('.p-multiselect-option')]
      expect(options.map((option) => option.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
        'Abandoned',
        'Parsed',
        'Unmapped Lines no rows',
      ])
      expect(options[2].getAttribute('aria-selected')).toBe('true')
      wrapper.unmount()
    })

    it('should offer Select All from 5 values, and a search box from 11', async () => {
      // Arrange
      const options = Array.from({ length: 11 }, (_, index) => `Value ${index}`)

      async function getHeader(optionCount: number) {
        const { wrapper } = await mountPickList({ options: options.slice(0, optionCount) })
        const header = document.body.querySelector('.p-multiselect-header')
        const result = {
          hasSelectAll: !!header?.querySelector('.p-checkbox'),
          hasSearch: !!header?.querySelector('input.p-multiselect-filter'),
        }
        wrapper.unmount()
        document.body.innerHTML = ''
        return result
      }

      // Act
      const actual = [
        await getHeader(4),
        await getHeader(5),
        await getHeader(10),
        await getHeader(11),
      ]

      // Assert
      expect(actual).toEqual([
        { hasSelectAll: false, hasSearch: false },
        { hasSelectAll: true, hasSearch: false },
        { hasSelectAll: true, hasSearch: false },
        { hasSelectAll: true, hasSearch: true },
      ])
    })

    it('should close for Done, without changing the filter', async () => {
      // Arrange
      const { wrapper, multiSelect } = await mountPickList()
      const buttons = document.body.querySelectorAll<HTMLButtonElement>(
        '.p-multiselect-overlay button',
      )
      const doneButton = [...buttons].find((button) => button.textContent?.trim() === 'Done')

      // Act
      doneButton!.click()
      await new Promise((resolve) => setTimeout(resolve, 0)) // The list hides after a tick, for screen readers
      await nextTick()

      // Assert
      expect(wrapper.emitted('update:filter')).toBeUndefined()
      expect((multiSelect.vm as unknown as { overlayVisible: boolean }).overlayVisible).toBe(false)
      wrapper.unmount()
    })
  })

  describe('a date filter', () => {
    const column: TableColumn = { id: 'processed', isFilterable: true, filterMode: 'date' }

    function mountDateFilter(filter: ColumnFilter | undefined = undefined) {
      return mount(TableColumnFilter, {
        props: { column, label: 'Processed', options: [], filter },
        attachTo: createScrollParent(),
        // PrimeVue listens for scrolls once the calendar's transition ends
        global: { plugins: [PrimeVue], stubs: { transition: false } },
      })
    }

    async function openCalendar(wrapper: ReturnType<typeof mountDateFilter>) {
      await wrapper.find('input').trigger('click')
      await nextTick()
    }

    function findBarButton(label: string) {
      const buttons = document.body.querySelectorAll<HTMLButtonElement>(
        '.p-datepicker-buttonbar button',
      )
      return [...buttons].find((button) => button.textContent?.trim() === label)
    }

    // The calendar asks whether the screen is small, which jsdom can't answer
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }))
    })
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
      document.body.innerHTML = ''
    })

    it('should offer Today, Week, Month, Clear and Done below the calendar', async () => {
      // Arrange
      const wrapper = mountDateFilter()

      // Act
      await openCalendar(wrapper)

      // Assert
      const labels = [...document.body.querySelectorAll('.p-datepicker-buttonbar button')].map(
        (button) => button.textContent?.trim(),
      )
      expect(labels).toEqual(['Today', 'Week', 'Month', 'Clear', 'Done'])
      wrapper.unmount()
    })

    it('should close for Done, without changing the filter', async () => {
      // Arrange
      const wrapper = mountDateFilter()
      await openCalendar(wrapper)

      // Act
      findBarButton('Done')!.click()
      await nextTick()

      // Assert
      expect(wrapper.emitted('update:filter')).toBeUndefined()
      expect(
        (wrapper.findComponent({ name: 'DatePicker' }).vm as unknown as { overlayVisible: boolean })
          .overlayVisible,
      ).toBe(false)
      wrapper.unmount()
    })

    it('should filter to the last 7 days for Week, and close the calendar', async () => {
      // Arrange
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 11, 8, 15, 30))
      const wrapper = mountDateFilter()
      await openCalendar(wrapper)

      // Act
      findBarButton('Week')!.click()
      await nextTick()

      // Assert
      expect(wrapper.emitted('update:filter')).toEqual([
        [{ mode: 'date', from: new Date(2026, 11, 2), to: new Date(2026, 11, 8) }],
      ])
      expect(
        (wrapper.findComponent({ name: 'DatePicker' }).vm as unknown as { overlayVisible: boolean })
          .overlayVisible,
      ).toBe(false)
      wrapper.unmount()
    })

    it('should stay open after the first day, even when the table scrolls, and close after both', async () => {
      // Arrange
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 11, 8, 15, 30))
      const wrapper = mountDateFilter()
      const isOpen = () =>
        (wrapper.findComponent({ name: 'DatePicker' }).vm as unknown as { overlayVisible: boolean })
          .overlayVisible
      // PrimeVue mounts what holds the calendar a tick later, and only then runs its opening transition
      await nextTick()
      await openCalendar(wrapper)
      await vi.advanceTimersByTimeAsync(1000)

      async function pickDay(day: number) {
        const days = document.body.querySelectorAll<HTMLElement>(
          'td:not(.p-datepicker-other-month) > .p-datepicker-day',
        )
        ;[...days].find((cell) => cell.textContent?.trim() === String(day))!.click()
        await wrapper.setProps({
          filter: wrapper.emitted<[ColumnFilter]>('update:filter')!.at(-1)![0],
        })
        // Fewer rows than the table was scrolled past scroll it
        wrapper.element.closest('.scroll-parent')!.dispatchEvent(new Event('scroll'))
        await vi.advanceTimersByTimeAsync(1000)
      }

      // Act
      await pickDay(2)

      // Assert
      expect(isOpen()).toBe(true)

      // Act
      await pickDay(4)

      // Assert
      expect(isOpen()).toBe(false)
      expect(wrapper.emitted('update:filter')!.at(-1)).toEqual([
        { mode: 'date', from: new Date(2026, 11, 2), to: new Date(2026, 11, 4) },
      ])
      wrapper.unmount()
    })

    it('should clear the filter for Clear', async () => {
      // Arrange
      const wrapper = mountDateFilter({ mode: 'date', from: new Date(2026, 11, 2), to: null })
      await openCalendar(wrapper)

      // Act
      findBarButton('Clear')!.click()
      await nextTick()

      // Assert
      expect(wrapper.emitted('update:filter')).toEqual([[{ mode: 'date', from: null, to: null }]])
      wrapper.unmount()
    })
  })

  describe('a text filter', () => {
    const column: TableColumn = { id: 'entity', isFilterable: true }

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should clear at once for its clear button, even before the text typed applies', async () => {
      // Arrange
      vi.useFakeTimers()
      const wrapper = mount(TableColumnFilter, {
        props: { column, label: 'Entity', options: [], filter: undefined },
        global: { plugins: [PrimeVue] },
      })
      await wrapper.find('input[aria-label="Search Entity"]').setValue('acme')

      // Act
      await wrapper.find('button[aria-label="Clear the search"]').trigger('click')
      vi.advanceTimersByTime(FILTER_TEXT_DELAY_MS)

      // Assert
      expect(wrapper.emitted('update:filter')?.at(0)).toEqual([{ mode: 'string', text: '' }])
      expect(wrapper.emitted('update:filter')?.every(([filter]) => filter.text === '')).toBe(true)
      expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
      wrapper.unmount()
    })
  })
})
