import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { TableColumn } from '../../models/dynamic-ui/TableColumn'
import type { ColumnFilter } from '../../utils/tableFilter'
import TableColumnFilter from '../TableColumnFilter.vue'

describe('TableColumnFilter', () => {
  describe('a pick list', () => {
    const column: TableColumn = { id: 'status', isFilterable: true, filterMode: 'category' }

    afterEach(() => {
      document.body.innerHTML = ''
    })

    async function mountPickList() {
      const wrapper = mount(TableColumnFilter, {
        props: { column, label: 'Status', options: ['Abandoned', 'Parsed'], filter: undefined },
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
        attachTo: document.body,
        global: { plugins: [PrimeVue] },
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
})
