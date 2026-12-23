<script lang="ts">
/**
 * TableColumnFilter @component
 *
 * This is a Vue Single File Component (SFC) that renders the filter in a table column's header, by the column's filter
 * mode (see getFilterMode): text to look for, the values to keep, a range of days, or one of two values (a boolean's,
 * as the text the column shows for each). A column that comes to have the other of the first two modes keeps the one the
 * user has a filter in. Text applies once the user stops typing, and clearing it (its ×) at once. The range of days has quick picks below its calendar: Today, Week (the last 7 days) and Month (the
 * last month), each ending today, with Clear and Done beside them. The calendar stays open until both days are picked,
 * and a pick list for more picks; Done (or Escape, or clicking elsewhere) closes either before that. A chosen value no row has now stays in the pick list, marked
 * "no rows", so the user sees why rows are left out and can clear it (see getCategoryFilterOptions).
 */
export default {}
</script>

<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import { computed, ref, watch } from 'vue'
import type { TableColumn } from '../models/dynamic-ui/TableColumn'
import SearchInput from './SearchInput.vue'
import type { BooleanFilterOption, ColumnFilter, DateFilterPreset } from '../utils/tableFilter'
import { FILTER_TEXT_DELAY_MS, getDateFilterPresetRange, getFilterMode } from '../utils/tableFilter'

const props = defineProps<{
  /** The column to filter. */
  column: TableColumn
  /** What the column is called, for the filter's accessible name. */
  label: string
  /** The values a category filter offers. */
  options: ReadonlyArray<string>
  /** The options chosen that no row has now, marked as such. Undefined: none. */
  absentOptions?: ReadonlyArray<string>
  /** The values a boolean filter offers, each as the text the column shows for it. Undefined: none. */
  booleanOptions?: ReadonlyArray<BooleanFilterOption>
  /** What the user has chosen. Undefined: nothing. */
  filter: ColumnFilter | undefined
}>()

const emit = defineEmits<{ 'update:filter': [filter: ColumnFilter] }>()

/** The most values a pick list offers without Select All. */
const SELECT_ALL_MAX_HIDDEN_OPTIONS = 4

/** The most values a pick list offers without a search box. */
const SEARCH_MAX_HIDDEN_OPTIONS = 10

const datePresets: ReadonlyArray<{ label: string; value: DateFilterPreset }> = [
  { label: 'Today', value: 'today' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
]

/** What this uses of PrimeVue's (4.5.5) own state in DatePicker and MultiSelect, which have no props for it. */
interface PickerOverlay {
  overlayVisible: boolean
  scrollHandler: {
    bindScrollListener: () => void
    unbindScrollListener: () => void
    destroy: () => void
  } | null
  alignOverlay: () => void
}

const datePickerRef = ref<InstanceType<typeof DatePicker> | null>(null)
const multiSelectRef = ref<InstanceType<typeof MultiSelect> | null>(null)

const mode = computed(() => getFilterMode(props.column, props.filter))

// Select All is for picking all but a few values. A short list's values are as quick to pick one by one, and picking
// every one is the same as picking none.
const hasSelectAll = computed(() => props.options.length > SELECT_ALL_MAX_HIDDEN_OPTIONS)
const hasSearch = computed(() => props.options.length > SEARCH_MAX_HIDDEN_OPTIONS)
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

// At once, rather than once the text would apply. The pending text, if any, applies as cleared too.
function clearText() {
  text.value = ''
  void emitText('')
  emit('update:filter', { mode: 'string', text: '' })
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

// Closes the calendar, for Done and the quick picks. PrimeVue has no method for it.
function closeCalendar() {
  const datePicker = datePickerRef.value as unknown as PickerOverlay | null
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

/**
 * Makes an open calendar or pick list follow its box when something scrolls. PrimeVue closes it instead, but a pick
 * itself can scroll the table, by leaving fewer rows than it was scrolled past, and the user may not be done. PrimeVue
 * makes its own handler only when the picker has none.
 */
function keepOpenOnScroll(picker: PickerOverlay) {
  const align = () => picker.alignOverlay()
  const unbind = () => window.removeEventListener('scroll', align, true)
  picker.scrollHandler = {
    // Capturing, as a scroll doesn't bubble
    bindScrollListener: () => window.addEventListener('scroll', align, true),
    unbindScrollListener: unbind,
    destroy: unbind,
  }
}

watch(
  () => datePickerRef.value ?? multiSelectRef.value,
  (picker) => {
    if (picker) {
      keepOpenOnScroll(picker as unknown as PickerOverlay)
    }
  },
  { flush: 'post', immediate: true },
)

// Clearing every filter (VuescapeTable's Clear filters) clears the text as typed too
watch(
  () => props.filter,
  (filter) => {
    if (!filter || (filter.mode === 'string' && filter.text === '')) {
      text.value = ''
    }
  },
)
</script>

<template>
  <div class="vuescape-table-column-filter">
    <SearchInput
      v-if="mode === 'string'"
      :modelValue="text"
      :ariaLabel="`Search ${props.label}`"
      fluid
      @update:modelValue="setText"
      @clear="clearText"
    />
    <MultiSelect
      v-else-if="mode === 'category'"
      ref="multiSelectRef"
      :modelValue="categoryValues"
      :options="[...props.options]"
      :ariaLabel="ariaLabel"
      :filter="hasSearch"
      :showToggleAll="hasSelectAll"
      :maxSelectedLabels="1"
      overlayClass="vuescape-table-column-filter__overlay"
      selectedItemsLabel="{0} selected"
      placeholder="All"
      size="small"
      showClear
      fluid
      @update:modelValue="setCategoryValues"
    >
      <template #option="{ option }">
        <span>{{ option }}</span>
        <span
          v-if="props.absentOptions?.includes(option)"
          class="vuescape-table-column-filter__absent"
        >
          no rows
        </span>
      </template>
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
      hideOnRangeSelection
      placeholder="Any date"
      size="small"
      showButtonBar
      fluid
      @update:modelValue="setDateRange"
    >
      <!-- The quick picks on the left; Clear and Done on the right. Done is dismissal only, for a range's first day
         alone: the filter applies on every change, and the calendar closes itself once both days are picked. -->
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
      :options="[...(props.booleanOptions ?? [])]"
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
/* A chosen value no row has now: secondary to the value itself. In the pick list, appended to the body. */
.vuescape-table-column-filter__absent {
  margin-left: 0.5rem;
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
}
/* The pick lists' clear ×, drawn as big as the text filter's (SearchInput's). That one is Font Awesome's light xmark at
   the small box's font size, which draws 5/8 of it; PrimeVue's × draws 11/14 of its box, so the box is 0.8 of that size. */
.vuescape-table-column-filter .p-multiselect-clear-icon,
.vuescape-table-column-filter .p-select-clear-icon {
  width: calc(var(--p-form-field-sm-font-size) * 0.8);
  height: calc(var(--p-form-field-sm-font-size) * 0.8);
}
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
