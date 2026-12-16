import { describe, expect, it } from 'vitest'

import type { TableColumn } from '../../models/dynamic-ui/TableColumn'
import type { TableViewShape, TableViewState } from '../tableViewState'
import {
  fromTableViewQuery,
  getTableViewQueryKeys,
  INITIAL_TABLE_VIEW_STATE,
  toTableViewQuery,
} from '../tableViewState'

const columns: Array<TableColumn> = [
  { id: 'file', isFilterable: true, isSortable: true },
  { id: 'status', isFilterable: true, isSortable: true, filterMode: 'category' },
  { id: 'processed', isFilterable: true, isSortable: true, filterMode: 'date' },
  { id: 'onHold', isFilterable: true, filterMode: 'boolean' },
  { id: 'notes' },
  // A filterable column whose id the page's query already uses keeps its filter out of the query
  { id: 'tab', isFilterable: true },
]

const shape: TableViewShape = { columns, isSearchable: true }

const state: TableViewState = {
  search: 'acme hotels',
  columnIdToFilterMap: {
    file: { mode: 'string', text: 'report' },
    status: { mode: 'category', values: ['Failed', 'On Hold, waiting'] },
    processed: { mode: 'date', from: new Date(2026, 11, 1), to: new Date(2026, 11, 11) },
    onHold: { mode: 'boolean', value: false },
    tab: { mode: 'string', text: 'kept out' },
  },
  sort: { columnId: 'processed', order: -1 },
}

describe('getTableViewQueryKeys', () => {
  it("should name the search's, the sort's and the filterable columns' keys", () => {
    expect(getTableViewQueryKeys(shape)).toEqual([
      'q',
      'sort',
      'file',
      'status',
      'processed',
      'onHold',
    ])
  })

  it('should leave out the search when the table has none, and tolerate no columns', () => {
    expect(getTableViewQueryKeys({ columns, isSearchable: false })).not.toContain('q')
    expect(getTableViewQueryKeys({})).toEqual(['sort'])
  })
})

describe('toTableViewQuery', () => {
  it('should write each part of the state by its filter mode', () => {
    expect(toTableViewQuery(state, shape)).toEqual({
      q: 'acme hotels',
      sort: '-processed',
      file: '~report',
      status: ['Failed', 'On Hold, waiting'],
      processed: '2026-12-01..2026-12-11',
      onHold: 'false',
    })
  })

  it('should remove the keys the state leaves unused', () => {
    expect(toTableViewQuery(INITIAL_TABLE_VIEW_STATE, shape)).toEqual({
      q: undefined,
      sort: undefined,
      file: undefined,
      status: undefined,
      processed: undefined,
      onHold: undefined,
    })
  })

  it("should leave out a date range's open end, and a filter made for another filter mode", () => {
    // Arrange
    const systemUnderTest: TableViewState = {
      ...INITIAL_TABLE_VIEW_STATE,
      columnIdToFilterMap: {
        processed: { mode: 'date', from: new Date(2026, 11, 1), to: null },
        status: { mode: 'boolean', value: true },
      },
      sort: { columnId: 'file', order: 1 },
    }

    // Act
    const actual = toTableViewQuery(systemUnderTest, shape)

    // Assert
    expect(actual.processed).toBe('2026-12-01..')
    expect(actual.status).toBeUndefined()
    expect(actual.sort).toBe('file')
  })
})

describe('fromTableViewQuery', () => {
  it('should read back what toTableViewQuery writes', () => {
    // Arrange
    const query = toTableViewQuery(state, shape) as Record<string, string | Array<string>>

    // Act
    const actual = fromTableViewQuery(query, shape)

    // Assert
    // All but the filter kept out of the query (the column with the id 'tab')
    const { file, status, processed, onHold } = state.columnIdToFilterMap
    expect(actual).toEqual({ ...state, columnIdToFilterMap: { file, status, processed, onHold } })
  })

  it('should read back a text filter as text and picked values as picked, whichever of the two its column has now', () => {
    // Arrange: file has a text filter, and status a pick of values
    const { columnIdToFilterMap } = {
      columnIdToFilterMap: {
        file: { mode: 'category', values: ['a.xlsx', '~$b.xlsx', '=c.xlsx'] },
        status: { mode: 'string', text: '~fail' },
      },
    } satisfies Partial<TableViewState>
    const query = toTableViewQuery({ ...INITIAL_TABLE_VIEW_STATE, columnIdToFilterMap }, shape)

    // Act
    const actual = fromTableViewQuery(query as Record<string, string | Array<string>>, shape)

    // Assert
    expect(query).toMatchObject({ file: ['a.xlsx', '=~$b.xlsx', '==c.xlsx'], status: '~~fail' })
    expect(actual.columnIdToFilterMap).toEqual(columnIdToFilterMap)
  })

  it('should read one category as a list of one, and an open-ended date range', () => {
    const actual = fromTableViewQuery({ status: 'Failed', processed: '..2026-12-11' }, shape)

    expect(actual.columnIdToFilterMap).toEqual({
      status: { mode: 'category', values: ['Failed'] },
      processed: { mode: 'date', from: null, to: new Date(2026, 11, 11) },
    })
  })

  it("should leave out what the table can't use", () => {
    // Act
    const actual = fromTableViewQuery(
      {
        q: 'ignored without a search',
        sort: '-onHold',
        processed: '2026-02-30..',
        onHold: 'maybe',
        notes: 'not filterable',
        tab: 'onboarding',
        file: '~',
      },
      { columns, isSearchable: false },
    )

    // Assert
    expect(actual).toEqual(INITIAL_TABLE_VIEW_STATE)
  })

  it('should leave out a sort by a column the table no longer has', () => {
    expect(fromTableViewQuery({ sort: 'renamed' }, shape).sort).toBeNull()
  })
})
