import type { LocationQuery, LocationQueryValue } from 'vue-router'

import type { TableColumn } from '../models/dynamic-ui/TableColumn'
import type { RouteQueryPatch } from './routeQuery'
import type { ColumnFilter } from './tableFilter'
import { getFilterMode, isColumnFilterActive } from './tableFilter'

/**
 * The column a table is sorted by, ascending (1) or descending (-1).
 */
export interface TableSort {
  columnId: string
  order: 1 | -1
}

/**
 * How the user has the table: its search (as applied, once the user stops typing), what they've chosen in its
 * columns' filters, and its sort. Kept by a page's tabs while the user is on another tab (TableTabs), and put in the
 * page's query when the page asks (see RetainConfig.tableState).
 */
export interface TableViewState {
  search: string
  columnIdToFilterMap: Readonly<Record<string, ColumnFilter>>
  sort: TableSort | null
}

/**
 * What the query of a table's view state depends on: its columns, and whether it has a search.
 */
export interface TableViewShape {
  columns?: ReadonlyArray<TableColumn> | null
  isSearchable?: boolean | null
}

/**
 * A table as it starts: no search, no filters and no sort.
 */
export const INITIAL_TABLE_VIEW_STATE: TableViewState = Object.freeze({
  search: '',
  columnIdToFilterMap: Object.freeze({}),
  sort: null,
})

/** The query key of the table's search. */
export const TABLE_SEARCH_QUERY_KEY = 'q'

/** The query key of the table's sort: the column's id, after a minus when descending. */
export const TABLE_SORT_QUERY_KEY = 'sort'

/**
 * Query keys a column's filter can't have, as the table or the page uses them: the search, the sort, the selected tab
 * (TableTabs) and the retain opt-out (installRetainQueryGuards). A filterable column with one of these ids keeps its
 * filter out of the query.
 */
const RESERVED_QUERY_KEYS: ReadonlyArray<string> = [
  TABLE_SEARCH_QUERY_KEY,
  TABLE_SORT_QUERY_KEY,
  'tab',
  'retain',
]

// The range of a date filter in the query, e.g. 2026-12-01..2026-12-11, either end left out when open
const DATE_RANGE_SEPARATOR = '..'
const queryDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/

// Starts a text filter in the query, e.g. ~report, to tell it from a picked value: the column may be given the other
// filter mode by the time the query is read (see getFilterMode), and a picked value is the whole of what a cell shows
const TEXT_FILTER_PREFIX = '~'
// Starts a picked value that itself starts with one of these prefixes, e.g. =~$budget.xlsx
const PICKED_VALUE_PREFIX = '='

function toQueryPickedValue(value: string): string {
  const needsPrefix = value.startsWith(TEXT_FILTER_PREFIX) || value.startsWith(PICKED_VALUE_PREFIX)
  return needsPrefix ? `${PICKED_VALUE_PREFIX}${value}` : value
}

function fromQueryPickedValue(value: string): string {
  return value.startsWith(PICKED_VALUE_PREFIX) ? value.slice(PICKED_VALUE_PREFIX.length) : value
}

function getQueryFilterColumns(shape: TableViewShape): Array<TableColumn> {
  const result = (shape.columns ?? []).filter(
    (column) => column.isFilterable && !RESERVED_QUERY_KEYS.includes(column.id),
  )
  return result
}

/**
 * The query keys a table's view state uses: its search's (when it has one), its sort's and its filterable columns'.
 */
export function getTableViewQueryKeys(shape: TableViewShape): Array<string> {
  const result = [
    ...(shape.isSearchable ? [TABLE_SEARCH_QUERY_KEY] : []),
    TABLE_SORT_QUERY_KEY,
    ...getQueryFilterColumns(shape).map((column) => column.id),
  ]
  return result
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

// A day as the user picked it, in their time zone
function formatQueryDate(date: Date | null): string {
  return date ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` : ''
}

function parseQueryDate(text: string): Date | null {
  const match = queryDatePattern.exec(text)
  if (!match) {
    return null
  }

  const [year, month, day] = match.slice(1).map(Number)
  const result = new Date(year, month - 1, day)
  // Rejects a day the month doesn't have, e.g. 2026-02-30, which Date would roll into March
  return result.getMonth() === month - 1 && result.getDate() === day ? result : null
}

function toQueryFilterValue(filter: ColumnFilter): string | Array<string> {
  switch (filter.mode) {
    case 'string':
      return `${TEXT_FILTER_PREFIX}${filter.text}`
    case 'category':
      return filter.values.map(toQueryPickedValue)
    case 'date':
      return `${formatQueryDate(filter.from)}${DATE_RANGE_SEPARATOR}${formatQueryDate(filter.to)}`
    case 'boolean':
      return String(filter.value)
  }
}

/**
 * The query of a table's view state: a value for each of its keys that's in use (see getTableViewQueryKeys), and
 * undefined for each that isn't, to remove it from the page's query (see replaceRouteQuery). E.g.
 * `q=acme&sort=-processed&status=Failed&status=On%20Hold&processed=2026-12-01..2026-12-11&file=~report`: a category
 * filter repeats its key for each value, a date filter's range leaves out an open end, and a text filter's text
 * follows a ~.
 */
export function toTableViewQuery(state: TableViewState, shape: TableViewShape): RouteQueryPatch {
  const result: RouteQueryPatch = {}
  if (shape.isSearchable) {
    result[TABLE_SEARCH_QUERY_KEY] = state.search.trim() ? state.search : undefined
  }
  result[TABLE_SORT_QUERY_KEY] = state.sort
    ? `${state.sort.order === -1 ? '-' : ''}${state.sort.columnId}`
    : undefined
  for (const column of getQueryFilterColumns(shape)) {
    const filter = state.columnIdToFilterMap[column.id]
    result[column.id] =
      filter && filter.mode === getFilterMode(column, filter) && isColumnFilterActive(filter)
        ? toQueryFilterValue(filter)
        : undefined
  }

  return result
}

function getQueryValues(value: LocationQueryValue | Array<LocationQueryValue> | undefined) {
  const values = Array.isArray(value) ? value : [value]
  return values.filter((item): item is string => typeof item === 'string')
}

function fromQueryFilterValue(column: TableColumn, values: Array<string>): ColumnFilter | null {
  const [first] = values
  switch (getFilterMode(column)) {
    // By how the value is written, not which of the two modes the column has now (see TEXT_FILTER_PREFIX)
    case 'string':
    case 'category': {
      if (first?.startsWith(TEXT_FILTER_PREFIX)) {
        const text = first.slice(TEXT_FILTER_PREFIX.length)
        return text ? { mode: 'string', text } : null
      }
      const categories = values.map(fromQueryPickedValue).filter(Boolean)
      return categories.length ? { mode: 'category', values: categories } : null
    }
    case 'date': {
      const [from, to, ...rest] = (first ?? '').split(DATE_RANGE_SEPARATOR)
      if (to === undefined || rest.length) {
        return null
      }
      const fromDate = from ? parseQueryDate(from) : null
      const toDate = to ? parseQueryDate(to) : null
      const isValid = (!from || fromDate) && (!to || toDate) && (fromDate || toDate)
      return isValid ? { mode: 'date', from: fromDate, to: toDate } : null
    }
    case 'boolean':
      return first === 'true' || first === 'false'
        ? { mode: 'boolean', value: first === 'true' }
        : null
  }
}

function fromQuerySort(value: string | undefined, shape: TableViewShape): TableSort | null {
  if (!value) {
    return null
  }

  const isDescending = value.startsWith('-')
  const columnId = isDescending ? value.slice(1) : value
  const isSortable = (shape.columns ?? []).some(
    (column) => column.id === columnId && column.isSortable,
  )
  return isSortable ? { columnId, order: isDescending ? -1 : 1 } : null
}

/**
 * A table's view state from a page's query (see toTableViewQuery). A value the table can't use, e.g. a sort by a
 * column that isn't sortable or a date that isn't one, is left out.
 */
export function fromTableViewQuery(query: LocationQuery, shape: TableViewShape): TableViewState {
  const columnIdToFilterMap: Record<string, ColumnFilter> = {}
  for (const column of getQueryFilterColumns(shape)) {
    const filter = fromQueryFilterValue(column, getQueryValues(query[column.id]))
    if (filter) {
      columnIdToFilterMap[column.id] = filter
    }
  }

  const result: TableViewState = {
    search: shape.isSearchable ? (getQueryValues(query[TABLE_SEARCH_QUERY_KEY])[0] ?? '') : '',
    columnIdToFilterMap,
    sort: fromQuerySort(getQueryValues(query[TABLE_SORT_QUERY_KEY])[0], shape),
  }
  return result
}
