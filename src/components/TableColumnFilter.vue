<script lang="ts">
/**
 * TableColumnFilter @component
 *
 * This is a Vue Single File Component (SFC) that renders the filter in a table column's header, by the column's filter
 * mode (see getFilterMode): text to look for, the values to keep, a range of days, or yes or no. Text applies once the
 * user stops typing.
 */
export default {}
</script>

<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import DatePicker from 'primevue/datepicker'
import InputText from 'primevue/inputtext'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import { computed, ref, watch } from 'vue'
import type { TableColumn } from '../models/dynamic-ui/TableColumn'
import type { ColumnFilter } from '../utils/tableFilter'
import { FILTER_TEXT_DELAY_MS, getFilterMode } from '../utils/tableFilter'

const props = defineProps<{
  /** The column to filter. */
  column: TableColumn
  /** What the column is called, for the filter's accessible name. */
  label: string
  /** The values a category filter offers. */
  options: ReadonlyArray<string>
  /** What the user has chosen. Undefined: nothing. */
  filter: ColumnFilter | undefined
}>()

const emit = defineEmits<{ 'update:filter': [filter: ColumnFilter] }>()

const booleanOptions = [
  { label: 'Yes', value: true },
  { label: 'No', value: false },
]

const mode = computed(() => getFilterMode(props.column))
const ariaLabel = computed(() => `Filter ${props.label}`)

// The text as typed, which the filter gets once the user stops typing
const text = ref(props.filter?.mode === 'string' ? props.filter.text : '')
const emitText = useDebounceFn(
  (value: string) => emit('update:filter', { mode: 'string', text: value }),
  FILTER_TEXT_DELAY_MS,
)

const categoryValues = computed(() =>
  props.filter?.mode === 'category' ? [...props.filter.values] : [],
)
const dateRange = computed(() =>
  props.filter?.mode === 'date' && (props.filter.from || props.filter.to)
    ? [props.filter.from, props.filter.to]
    : null,
)
const booleanValue = computed(() => (props.filter?.mode === 'boolean' ? props.filter.value : null))

function setText(value: string | null | undefined) {
  text.value = value ?? ''
  void emitText(text.value)
}

function setCategoryValues(values: Array<string> | null | undefined) {
  emit('update:filter', { mode: 'category', values: values ?? [] })
}

// The picker gives the first day once it's picked, then both, and null when cleared
function setDateRange(value: Date | Array<Date | null> | null | undefined) {
  const [from, to] = Array.isArray(value) ? value : [value ?? null, null]
  emit('update:filter', { mode: 'date', from: from ?? null, to: to ?? null })
}

function setBooleanValue(value: boolean | null | undefined) {
  emit('update:filter', { mode: 'boolean', value: value ?? null })
}

// Clearing every filter (VuescapeTable's Clear filters) clears the text as typed too
watch(
  () => props.filter,
  (filter) => {
    if (!filter) {
      text.value = ''
    }
  },
)
</script>

<template>
  <div class="vuescape-table-column-filter">
    <InputText
      v-if="mode === 'string'"
      :modelValue="text"
      :aria-label="ariaLabel"
      placeholder="Filter"
      size="small"
      fluid
      @update:modelValue="setText"
    />
    <MultiSelect
      v-else-if="mode === 'category'"
      :modelValue="categoryValues"
      :options="[...props.options]"
      :ariaLabel="ariaLabel"
      :filter="props.options.length > 10"
      :maxSelectedLabels="1"
      selectedItemsLabel="{0} selected"
      placeholder="All"
      size="small"
      showClear
      fluid
      @update:modelValue="setCategoryValues"
    />
    <DatePicker
      v-else-if="mode === 'date'"
      :modelValue="dateRange"
      :ariaLabel="ariaLabel"
      :manualInput="false"
      selectionMode="range"
      placeholder="Any date"
      size="small"
      showButtonBar
      fluid
      @update:modelValue="setDateRange"
    />
    <Select
      v-else-if="mode === 'boolean'"
      :modelValue="booleanValue"
      :options="booleanOptions"
      :ariaLabel="ariaLabel"
      optionLabel="label"
      optionValue="value"
      placeholder="All"
      size="small"
      showClear
      fluid
      @update:modelValue="setBooleanValue"
    />
  </div>
</template>

<style>
/* Wide enough for a date range, without widening a column for its filter alone */
.vuescape-table-column-filter {
  min-width: 8rem;
  font-weight: normal;
}
</style>
