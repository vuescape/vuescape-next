import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { describe, expect, it } from 'vitest'
import SearchInput from '../SearchInput.vue'

describe('SearchInput', () => {
  function mountSearchInput(modelValue: string) {
    return mount(SearchInput, {
      props: { modelValue, ariaLabel: 'Search the table' },
      attachTo: document.body,
      global: { plugins: [PrimeVue] },
    })
  }

  it('should offer no clear button while the box is empty', () => {
    const wrapper = mountSearchInput('')

    expect(wrapper.find('button[aria-label="Clear the search"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('should ask to clear, and put focus back in the box, for its clear button', async () => {
    // Arrange
    const wrapper = mountSearchInput('acme')
    const clearButton = wrapper.find('button[aria-label="Clear the search"]')

    // Act
    await clearButton.trigger('click')

    // Assert
    expect(wrapper.emitted('clear')).toEqual([[]])
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(document.activeElement).toBe(wrapper.find('input').element)
    wrapper.unmount()
  })
})
