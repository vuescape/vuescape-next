<script lang="ts">
/**
 * TableColumnFilter @component
 *
 * This is a Vue Single File Component (SFC) that renders the filter in a table column's header, by the column's filter
 * mode (see getFilterMode): text to look for, the values to keep, a range of days, or yes or no. Text applies once the
 * user stops typing. The range of days has quick picks below its calendar: Today, Week (the last 7 days) and Month (the
 * last month), each ending today, with Clear and Done beside them. A pick list stays open for more picks; its Done
 * button (or Escape, or clicking elsewhere) closes it.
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

// Closes the pick list from its Done button; focus goes back to the box
function closeCategoryList() {
  multiSelectRef.value?.hide(true)
}

// The picker gives the first day once it's picked, then both, and null when cleared
function setDateRange(value: Date | Array<Date | null> | null | undefined) {
  const [from, to] = Array.isArray(value) ? value : [value ?? null, null]
  emit('update:filter', { mode: 'date', from: from ?? null, to: to ?? null })
}

// Closes the calendar, for Done and the quick picks. PrimeVue (4.5.5) has no method for it: overlayVisible is the
// picker's own state.
function closeCalendar() {
  const datePicker = datePickerRef.value as unknown as { overlayVisible: boolean } | null
  if (datePicker) {
    datePicker.overlayVisible = false
  }
}

function setDatePreset(preset: DateFilterPreset) {
  const { from, to } = getDateFilterPresetRange(preset, new Date())
  emit('update:filter', { mode: 'date', from, to })

  // A quick pick is a whole choice, so the calendar closes, as Clear closes it
  closeCalendar()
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
      overlayClass="vuescape-table-column-filter__overlay"
      selectedItemsLabel="{0} selected"
      placeholder="All"
      size="small"
      showClear
      fluid
      @update:modelValue="setCategoryValues"
    >
      <!-- Dismissal only: the filter applies on every change, so Done has no apply semantics -->
      <template #footer>
        <div class="flex justify-end p-1 pt-0">
          <Button label="Done" severity="secondary" size="small" text @click="closeCategoryList" />
        </div>
      </template>
    </MultiSelect>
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
      <!-- The quick picks on the left; Clear and Done on the right. Done is dismissal only: the filter applies on
         every change, including a range's first day alone. -->
      <template #buttonbar="{ clearCallback }">
        <div class="flex gap-1">
          <Button
            v-for="preset in datePresets"
            :key="preset.value"
            :label="preset.label"
            size="small"
            link
            @click="setDatePreset(preset.value)"
          />
        </div>
        <div class="vuescape-table-column-filter__date-actions flex gap-1">
          <Button label="Clear" severity="secondary" size="small" text @click="clearCallback" />
          <Button label="Done" severity="secondary" size="small" text @click="closeCalendar" />
        </div>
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
/* Separates the quick picks from Clear and Done with a line shorter than the buttons (the height), which centering
   keeps from squeezing the buttons themselves. The calendar is appended to the body, outside this component, so the
   rule can't be scoped to it. */
.vuescape-table-column-filter__date-actions {
  border-left: 1px solid var(--p-content-border-color);
  padding-left: 0.4rem;
  margin-left: 0.25rem;
  height: 1.5rem;
  align-items: center;
}
/*
 * Labels the pick list's toggle-all checkbox, which PrimeVue renders bare with no prop or slot for a label. The list
 * is appended to the body, outside this component, so the overlay carries the class above (overlayClass). PrimeVue
 * fixes the checkbox root at the box's square; letting it grow puts the label inside it, where the root-filling
 * hidden input makes the label toggle too. The text lives in CSS by choice: the app isn't localized.
 */
.vuescape-table-column-filter__overlay .p-multiselect-header > .p-checkbox {
  width: auto;
  gap: 0.5rem;
  align-items: center;
}
.vuescape-table-column-filter__overlay .p-multiselect-header > .p-checkbox::after {
  content: '(Select All)';
  white-space: nowrap;
  font-size: 0.875rem;
}
</style>
