import type { TableCell } from '../models/dynamic-ui/TableCell'
import type { TableColumn } from '../models/dynamic-ui/TableColumn'
import type { TableRow } from '../models/dynamic-ui/TableRow'

/**
 * What the user has chosen in a column's filter, by the column's filter mode (see getFilterMode):
 * - string: text the cell's shown value contains, in any case
 * - category: the shown values to keep
 * - date: the first and last day to keep, either of them open
 * - boolean: the value to keep
 */
export type ColumnFilter =
  | { mode: 'string'; text: string }
  | { mode: 'category'; values: ReadonlyArray<string> }
  | { mode: 'date'; from: Date | null; to: Date | null }
  | { mode: 'boolean'; value: boolean | null }

export type ColumnFilterMode = ColumnFilter['mode']

/**
 * How long after the user stops typing a search or a text filter applies, so the rows don't change at every key.
 */
export const FILTER_TEXT_DELAY_MS = 300

/**
 * The rows a filter keeps, and the rows kept only for their child rows, which are shown expanded so the matches show.
 */
export interface FilteredRows {
  rows: Array<TableRow>
  ancestorRowIds: Set<string>
}

// Both read the text a column's cells show, so either works on any column the other does
const isShownTextMode = (mode: ColumnFilterMode) => mode === 'string' || mode === 'category'

/**
 * A column's filter mode. A filterable column without one filters on its text.
 *
 * A server can choose between text and category by how many values the column has, so its choice can change with the
 * rows (e.g. a refresh). One the user has a filter in keeps that filter's mode instead: text can't always be turned
 * into values to pick, nor values into text, and the rows shown would change. That holds once the user empties the
 * filter too, so its box isn't swapped for another as they type.
 *
 * @param column - The column.
 * @param filter - What the user has chosen in the column's filter. Undefined: nothing yet.
 */
export function getFilterMode(
  column: TableColumn,
  filter?: ColumnFilter | undefined,
): ColumnFilterMode {
  const mode = column.filterMode ?? 'string'
  return filter && isShownTextMode(filter.mode) && isShownTextMode(mode) ? filter.mode : mode
}

/**
 * A filter with nothing chosen, in the same mode, so its column keeps it (see getFilterMode).
 */
export function getEmptyFilter({ mode }: ColumnFilter): ColumnFilter {
  switch (mode) {
    case 'string':
      return { mode, text: '' }
    case 'category':
      return { mode, values: [] }
    case 'date':
      return { mode, from: null, to: null }
    case 'boolean':
      return { mode, value: null }
  }
}

/**
 * Whether a filter leaves any row out. A filter with nothing chosen keeps every row.
 */
export function isColumnFilterActive(filter: ColumnFilter | undefined): boolean {
  switch (filter?.mode) {
    case 'string':
      return filter.text.trim() !== ''
    case 'category':
      return filter.values.length > 0
    case 'date':
      return filter.from !== null || filter.to !== null
    case 'boolean':
      return filter.value !== null
    default:
      return false
  }
}

/**
 * The words of a search, in lower case. A row matches the search when it has every word.
 */
export function getKeywords(search: string): Array<string> {
  return search.toLowerCase().split(/\s+/).filter(Boolean)
}

// The text a cell shows. VuescapeTable stands in a null character for a blank value, so blanks sort first.
function getCellText(cell: TableCell | undefined): string {
  const result = cell?.displayValue ?? ''
  return result === '\u0000' ? '' : result
}

/**
 * Whether each word appears in the shown text of one of the row's cells (the row's own, not its child rows').
 */
export function matchesKeywords(
  row: TableRow,
  columns: ReadonlyArray<TableColumn>,
  keywords: ReadonlyArray<string>,
): boolean {
  const texts = columns.map((column) => getCellText(row.cells[column.id]).toLowerCase())
  return keywords.every((keyword) => texts.some((text) => text.includes(keyword)))
}

const isoDatePattern = /^\d{4}-\d{2}-\d{2}/

/**
 * A cell's date: its comparable date, or its comparable text when that is an ISO 8601 date, as a server sends a
 * date column to sort it. Null when it has neither.
 */
export function getCellDate(cell: TableCell | undefined): Date | null {
  const comparableValue = cell?.comparableValue
  const value =
    comparableValue?.dateValue ??
    (isoDatePattern.test(comparableValue?.stringValue ?? '') ? comparableValue?.stringValue : null)
  if (value == null) {
    return null
  }

  const result = new Date(value)
  return Number.isNaN(result.getTime()) ? null : result
}

function getStartOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function getEndOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
}

/**
 * Whether a cell passes a column's filter. A filter with nothing chosen passes every cell.
 */
export function matchesColumnFilter(cell: TableCell | undefined, filter: ColumnFilter): boolean {
  if (!isColumnFilterActive(filter)) {
    return true
  }

  switch (filter.mode) {
    case 'string':
      return getCellText(cell).toLowerCase().includes(filter.text.trim().toLowerCase())
    case 'category':
      return filter.values.includes(getCellText(cell))
    case 'date': {
      const date = getCellDate(cell)
      return (
        date !== null &&
        (filter.from === null || date >= getStartOfDay(filter.from)) &&
        (filter.to === null || date <= getEndOfDay(filter.to))
      )
    }
    case 'boolean':
      return cell?.comparableValue?.booleanValue === filter.value
  }
}

/**
 * The quick picks a date filter offers, each a range of days ending today: today alone, the last 7 days, and the last
 * month (from the same day last month).
 */
export type DateFilterPreset = 'today' | 'week' | 'month'

/**
 * The days a date filter's quick pick keeps, as the filter's first and last day (see matchesColumnFilter, which keeps
 * both whole days). A month back from a day the earlier month doesn't have (e.g. March 31) starts on that month's last
 * day.
 *
 * @param preset - The quick pick.
 * @param today - Today, in the browser's time zone.
 */
export function getDateFilterPresetRange(
  preset: DateFilterPreset,
  today: Date,
): { from: Date; to: Date } {
  const to = getStartOfDay(today)
  const year = to.getFullYear()
  const month = to.getMonth()
  const day = to.getDate()

  let from: Date
  switch (preset) {
    case 'today':
      from = to
      break
    case 'week':
      from = new Date(year, month, day - 6)
      break
    case 'month': {
      const lastDayOfEarlierMonth = new Date(year, month, 0).getDate()
      from = new Date(year, month - 1, Math.min(day, lastDayOfEarlierMonth))
      break
    }
  }

  const result = { from, to }
  return result
}

/**
 * Whether a row matches a search and its columns' filters, or null when neither leaves any row out.
 *
 * @param columns - The table's columns. Only the filterable ones' filters apply, and only when made for the column's
 * filter mode (see getFilterMode): a filter kept from before the column's mode changed (e.g. a text column that became
 * a date one) is left out rather than filter rows in a way its column's filter can't show.
 * @param search - What the user searched for. Empty when the table has no search.
 * @param columnIdToFilterMap - The columns' filters, by column id.
 */
export function createRowFilter(
  columns: ReadonlyArray<TableColumn>,
  search: string,
  columnIdToFilterMap: Readonly<Record<string, ColumnFilter>>,
): ((row: TableRow) => boolean) | null {
  const keywords = getKeywords(search)
  const activeFilters = columns
    .filter((column) => column.isFilterable)
    .map((column) => ({ column, columnId: column.id, filter: columnIdToFilterMap[column.id] }))
    .filter(
      ({ column, filter }) =>
        filter?.mode === getFilterMode(column, filter) && isColumnFilterActive(filter),
    )

  if (!keywords.length && !activeFilters.length) {
    return null
  }

  return (row) =>
    matchesKeywords(row, columns, keywords) &&
    activeFilters.every(({ columnId, filter }) => matchesColumnFilter(row.cells[columnId], filter))
}

/**
 * The rows a filter keeps. A matching row keeps all its child rows. A row that doesn't match is kept with only those
 * of its child rows that match or lead to a match, and is listed in ancestorRowIds.
 */
export function filterTree(
  rows: ReadonlyArray<TableRow>,
  isMatch: (row: TableRow) => boolean,
): FilteredRows {
  const ancestorRowIds = new Set<string>()

  const filterRows = (rowsToFilter: ReadonlyArray<TableRow>): Array<TableRow> =>
    rowsToFilter.flatMap((row) => {
      if (isMatch(row)) {
        return [row]
      }

      const childRows = row.childRows?.length ? filterRows(row.childRows) : []
      if (!childRows.length) {
        return []
      }

      ancestorRowIds.add(row.id)
      return [{ ...row, childRows }]
    })

  const result: FilteredRows = { rows: filterRows(rows), ancestorRowIds }
  return result
}

const collator = new Intl.Collator(undefined, { numeric: true })

/**
 * The values a category filter offers for a column: each value its cells show, child rows' included, once, in order.
 * Blank cells offer none.
 */
export function getCategoryOptions(rows: ReadonlyArray<TableRow>, columnId: string): Array<string> {
  const values = new Set<string>()
  const addValues = (rowsToRead: ReadonlyArray<TableRow>) => {
    for (const row of rowsToRead) {
      const text = getCellText(row.cells[columnId])
      if (text !== '') {
        values.add(text)
      }
      addValues(row.childRows ?? [])
    }
  }
  addValues(rows)

  const result = [...values].sort(collator.compare)
  return result
}

/**
 * What a category filter offers: the values its column's cells show (see getCategoryOptions), then the values chosen
 * that no cell shows any more, which are listed in absentValues. A chosen value can be missing after a refresh (no row
 * has it now, e.g. the last failure was dealt with), or from a kept filter or a link (e.g. a value since renamed or
 * removed). It stays chosen, and listed, so the filter never leaves rows out without showing why, and the user can
 * clear it; dropping it would show every row instead, and lose the choice when rows with the value come back.
 */
export function getCategoryFilterOptions(
  cellValues: ReadonlyArray<string>,
  filter: ColumnFilter | undefined,
): { options: Array<string>; absentValues: Array<string> } {
  const available = new Set(cellValues)
  const absentValues =
    filter?.mode === 'category' ? filter.values.filter((value) => !available.has(value)) : []

  const result = { options: [...cellValues, ...absentValues], absentValues }
  return result
}

/** A value a yes-or-no filter offers, and the text the column's cells show for it. */
export interface BooleanFilterOption {
  label: string
  value: boolean
}

// Only for a chosen value no cell shows, whose text the column doesn't give
const DEFAULT_BOOLEAN_LABELS = { true: 'Yes', false: 'No' }

/**
 * What a boolean filter offers for a column: true, then false, each as the text its cells show for it (e.g. "Locked"),
 * child rows' included. A value no cell has isn't offered, unless it's the one chosen, so the filter never leaves rows
 * out without showing why (see getCategoryFilterOptions).
 */
export function getBooleanFilterOptions(
  rows: ReadonlyArray<TableRow>,
  columnId: string,
  filter: ColumnFilter | undefined,
): Array<BooleanFilterOption> {
  const valueToLabelMap = new Map<boolean, string>()
  const addLabels = (rowsToRead: ReadonlyArray<TableRow>) => {
    for (const row of rowsToRead) {
      if (valueToLabelMap.size === 2) {
        return
      }
      const cell = row.cells[columnId]
      const value = cell?.comparableValue?.booleanValue
      const text = getCellText(cell)
      if (value != null && text !== '' && !valueToLabelMap.has(value)) {
        valueToLabelMap.set(value, text)
      }
      addLabels(row.childRows ?? [])
    }
  }
  addLabels(rows)

  const chosenValue = filter?.mode === 'boolean' ? filter.value : null
  const result = [true, false]
    .filter((value) => valueToLabelMap.has(value) || value === chosenValue)
    .map((value) => ({
      label: valueToLabelMap.get(value) ?? DEFAULT_BOOLEAN_LABELS[`${value}`],
      value,
    }))
  return result
}

/**
 * How many rows a table shows, e.g. "12 rows", or "3 of 12 rows" when a search or filter leaves some out. Counts
 * top-level rows.
 */
export function getRowCountText(
  shownCount: number,
  totalCount: number,
  isFiltered: boolean,
): string {
  const noun = totalCount === 1 ? 'row' : 'rows'
  const total = totalCount.toLocaleString()
  return isFiltered ? `${shownCount.toLocaleString()} of ${total} ${noun}` : `${total} ${noun}`
}
