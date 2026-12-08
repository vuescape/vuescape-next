<script lang="ts">
/**
 * TableColumnFilter @component
 *
 * This is a Vue Single File Component (SFC) that renders the filter in a table column's header, by the column's filter
 * mode (see getFilterMode): text to look for, the values to keep, a range of days, or yes or no. Text applies once the
 * user stops typing. The range of days has quick picks below its calendar: Today, Week (the last 7 days) and Month (the
 * last month), each ending today. A pick list closes once a value is picked; the user reopens it to pick more.
 */
export default {}
</script>

<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import InputText from 'primevue/inputtext'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import { computed, ref, watch } from 'vue'
import type { TableColumn } from '../models/dynamic-ui/TableColumn'
import type { ColumnFilter, DateFilterPreset } from '../utils/tableFilter'
import { FILTER_TEXT_DELAY_MS, getDateFilterPresetRange, getFilterMode } from '../utils/tableFilter'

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

const datePresets: ReadonlyArray<{ label: string; value: DateFilterPreset }> = [
  { label: 'Today', value: 'today' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
]

const booleanOptions = [
  { label: 'Yes', value: true },
  { label: 'No', value: false },
]

const datePickerRef = ref<InstanceType<typeof DatePicker> | null>(null)
const multiSelectRef = ref<InstanceType<typeof MultiSelect> | null>(null)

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

// Closes the list once a value is picked (or all of them), as most filters take one value; focus goes back to the box
function closeCategoryList() {
  multiSelectRef.value?.hide(true)
}

// The picker gives the first day once it's picked, then both, and null when cleared
function setDateRange(value: Date | Array<Date | null> | null | undefined) {
  const [from, to] = Array.isArray(value) ? value : [value ?? null, null]
  emit('update:filter', { mode: 'date', from: from ?? null, to: to ?? null })
}

function setDatePreset(preset: DateFilterPreset) {
  const { from, to } = getDateFilterPresetRange(preset, new Date())
  emit('update:filter', { mode: 'date', from, to })

  // A quick pick is a whole choice, so the calendar closes, as Clear closes it. PrimeVue (4.5.5) has no method for it:
  // overlayVisible is the picker's own state.
  const datePicker = datePickerRef.value as unknown as { overlayVisible: boolean } | null
  if (datePicker) {
    datePicker.overlayVisible = false
  }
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
      :aria-label="`Search ${props.label}`"
      placeholder="Search"
      size="small"
      fluid
      @update:modelValue="setText"
    />
    <MultiSelect
      v-else-if="mode === 'category'"
      ref="multiSelectRef"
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
      @change="closeCategoryList"
    />
    <DatePicker
      v-else-if="mode === 'date'"
      ref="datePickerRef"
      :modelValue="dateRange"
      :ariaLabel="ariaLabel"
      :manualInput="false"
      selectionMode="range"
      placeholder="Any date"
      size="small"
      showButtonBar
      fluid
      @update:modelValue="setDateRange"
    >
      <!-- The quick picks on the left, Clear on the right -->
      <template #buttonbar="{ clearCallback }">
        <div class="flex gap-1">
          <Button
            v-for="preset in datePresets"
            :key="preset.value"
            :label="preset.label"
            severity="secondary"
            size="small"
            text
            @click="setDatePreset(preset.value)"
          />
        </div>
        <Button label="Clear" severity="secondary" size="small" text @click="clearCallback" />
      </template>
    </DatePicker>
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
