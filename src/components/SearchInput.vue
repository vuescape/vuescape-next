<script lang="ts">
/**
 * SearchInput @component
 *
 * This is a Vue Single File Component (SFC) that renders a box to type text to look for, with a button that clears it
 * once it has text. The button asks the parent to clear (clear), rather than emitting empty text, so a parent that
 * applies text only once the user stops typing can apply the clearing at once. Focus goes back to the box, as the
 * button goes away with the text.
 */
export default {}
</script>

<script setup lang="ts">
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import { ref } from 'vue'

const props = defineProps<{
  /** The text as typed. */
  modelValue: string
  /** What the box searches, for its accessible name, e.g. "Search the table". */
  ariaLabel: string
  /** Whether a magnifying glass shows at the box's start. Default: false. */
  hasSearchIcon?: boolean
  /** Whether the box fills its container's width. Default: false. */
  fluid?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [text: string]
  clear: []
}>()

const inputRef = ref<InstanceType<typeof InputText> | null>(null)

function clear() {
  emit('clear')
  // PrimeVue's types for InputText leave out its element
  const input = inputRef.value as unknown as { $el: HTMLInputElement } | null
  input?.$el.focus()
}
</script>

<template>
  <IconField class="vuescape-search-input">
    <InputIcon v-if="props.hasSearchIcon" class="fa-light fa-magnifying-glass" />
    <InputText
      ref="inputRef"
      :modelValue="props.modelValue"
      :aria-label="props.ariaLabel"
      placeholder="Search"
      size="small"
      :fluid="props.fluid"
      @update:modelValue="emit('update:modelValue', $event ?? '')"
    />
    <!-- PrimeVue's input icon class places it at the box's end, and makes the box keep its text clear of it -->
    <button
      v-if="props.modelValue"
      type="button"
      class="p-inputicon vuescape-search-input__clear"
      aria-label="Clear the search"
      @click="clear"
    >
      <i class="fa-light fa-xmark" aria-hidden="true" />
    </button>
  </IconField>
</template>

<style>
.vuescape-search-input__clear {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: var(--p-border-radius-sm);
  background: none;
  cursor: pointer;
}
.vuescape-search-input__clear:hover {
  color: var(--p-text-color);
}
.vuescape-search-input__clear:focus-visible {
  outline: var(--p-focus-ring-width) var(--p-focus-ring-style) var(--p-focus-ring-color);
  outline-offset: var(--p-focus-ring-offset);
}
</style>
