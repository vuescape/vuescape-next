import { describe, expect, it } from 'vitest'

import type { TableColumn } from '../../models/dynamic-ui/TableColumn'
import type { TableRow } from '../../models/dynamic-ui/TableRow'
import type { ColumnFilter, ColumnFilterMode } from '../tableFilter'
import {
  createRowFilter,
  filterTree,
  getBooleanFilterOptions,
  getCategoryFilterOptions,
  getCategoryOptions,
  getCellDate,
  getDateFilterPresetRange,
  getEmptyFilter,
  getFilterMode,
  getKeywords,
  getRowCountText,
  isColumnFilterActive,
  matchesColumnFilter,
  matchesKeywords,
} from '../tableFilter'

const columns: Array<TableColumn> = [
  { id: 'name', isFilterable: true },
  { id: 'state', isFilterable: true, filterMode: 'category' },
  { id: 'modified', isFilterable: true, filterMode: 'date' },
  { id: 'onHold', isFilterable: true, filterMode: 'boolean' },
  { id: 'notes' },
]

function row(
  id: string,
  name: string,
  state: string,
  modified: string,
  onHold: boolean,
  notes = '',
  childRows?: Array<TableRow>,
): TableRow {
  return {
    id,
    cells: {
      name: { displayValue: name },
      state: { displayValue: state },
      modified: { displayValue: modified, comparableValue: { stringValue: modified } },
      onHold: { displayValue: onHold ? 'Yes' : 'No', comparableValue: { booleanValue: onHold } },
      notes: { displayValue: notes },
    },
    childRows,
  }
}

const acme = row('1', 'Acme Hotels', 'Parsing', '2026-12-01T15:30:00', false, 'Waiting on Q3')
const birch = row('2', 'Birch Inns', 'Failed', '2026-12-03T09:00:00', true)
const cedar = row('3', 'Cedar Lodge', 'Parsing', '2026-12-05T23:59:00', false)
const rows = [acme, birch, cedar]

function ids(rowsToRead: ReadonlyArray<TableRow>) {
  return rowsToRead.map((r) => r.id)
}

describe('getFilterMode', () => {
  it("should be the column's filter mode, or string when it has none", () => {
    expect(getFilterMode({ id: 'a', filterMode: 'date' })).toBe('date')
    expect(getFilterMode({ id: 'a' })).toBe('string')
  })

  it.each<[TableColumn['filterMode'], ColumnFilter, ColumnFilterMode]>([
    ['category', { mode: 'string', text: 'abc' }, 'string'],
    ['string', { mode: 'category', values: ['Abcd'] }, 'category'],
    [undefined, { mode: 'category', values: ['Abcd'] }, 'category'],
    // Emptied by the user
    ['category', { mode: 'string', text: '' }, 'string'],
    // Not both read from the text shown
    ['date', { mode: 'string', text: 'abc' }, 'date'],
    ['string', { mode: 'boolean', value: true }, 'string'],
  ])(
    'should be, for a %s column with the filter %o, %s: a text or category filter keeps its own',
    (filterMode, filter, expected) => {
      expect(getFilterMode({ id: 'a', filterMode }, filter)).toBe(expected)
    },
  )
})

describe('getEmptyFilter', () => {
  it.each<ColumnFilter>([
    { mode: 'string', text: 'abc' },
    { mode: 'category', values: ['Abcd'] },
    { mode: 'date', from: new Date(2026, 11, 1), to: null },
    { mode: 'boolean', value: false },
  ])('should be a filter in the same mode that leaves no row out: %o', (filter) => {
    const actual = getEmptyFilter(filter)

    expect(actual.mode).toBe(filter.mode)
    expect(isColumnFilterActive(actual)).toBe(false)
  })
})

describe('isColumnFilterActive', () => {
  it.each([
    [undefined, false],
    [{ mode: 'string', text: '  ' }, false],
    [{ mode: 'string', text: 'a' }, true],
    [{ mode: 'category', values: [] }, false],
    [{ mode: 'category', values: ['a'] }, true],
    [{ mode: 'date', from: null, to: null }, false],
    [{ mode: 'date', from: null, to: new Date(2026, 0, 1) }, true],
    [{ mode: 'boolean', value: null }, false],
    [{ mode: 'boolean', value: false }, true],
  ] as const)('should be %o → %s', (filter, expected) => {
    expect(isColumnFilterActive(filter)).toBe(expected)
  })
})

describe('getKeywords', () => {
  it('should split a search into lower-case words', () => {
    expect(getKeywords('  Acme   HOTELS ')).toEqual(['acme', 'hotels'])
    expect(getKeywords('   ')).toEqual([])
  })
})

describe('matchesKeywords', () => {
  it('should match when every word is in some cell, in any case', () => {
    expect(matchesKeywords(acme, columns, ['acme', 'parsing'])).toBe(true)
    expect(matchesKeywords(acme, columns, ['q3'])).toBe(true)
    expect(matchesKeywords(acme, columns, ['acme', 'failed'])).toBe(false)
  })

  it('should not match the null character VuescapeTable puts in blank cells', () => {
    const blank: TableRow = { id: 'b', cells: { name: { displayValue: '\u0000' } } }

    expect(matchesKeywords(blank, columns, ['\u0000'])).toBe(false)
  })
})

describe('getCellDate', () => {
  it('should read a comparable date, or comparable text that is an ISO 8601 date', () => {
    expect(getCellDate({ comparableValue: { dateValue: new Date(2026, 11, 1) } })).toEqual(
      new Date(2026, 11, 1),
    )
    expect(getCellDate({ comparableValue: { stringValue: '2026-12-01T15:30:00' } })).toEqual(
      new Date(2026, 11, 1, 15, 30),
    )
  })

  it('should be null for other text, an invalid date or no comparable value', () => {
    expect(getCellDate({ comparableValue: { stringValue: 'Dec 1, 2026' } })).toBeNull()
    expect(getCellDate({ comparableValue: { stringValue: '2026-13-45' } })).toBeNull()
    expect(getCellDate({ displayValue: '2026-12-01' })).toBeNull()
    expect(getCellDate(undefined)).toBeNull()
  })
})

describe('getDateFilterPresetRange', () => {
  // Mid-afternoon, so a range that kept the time of day would show
  const today = new Date(2026, 11, 8, 15, 30)

  it('should keep only today for Today', () => {
    expect(getDateFilterPresetRange('today', today)).toEqual({
      from: new Date(2026, 11, 8),
      to: new Date(2026, 11, 8),
    })
  })

  it('should keep the last 7 days, today included, for Week', () => {
    expect(getDateFilterPresetRange('week', today)).toEqual({
      from: new Date(2026, 11, 2),
      to: new Date(2026, 11, 8),
    })
    expect(getDateFilterPresetRange('week', new Date(2026, 0, 3))).toEqual({
      from: new Date(2025, 11, 28),
      to: new Date(2026, 0, 3),
    })
  })

  it('should keep from the same day last month for Month', () => {
    expect(getDateFilterPresetRange('month', today)).toEqual({
      from: new Date(2026, 10, 8),
      to: new Date(2026, 11, 8),
    })
    expect(getDateFilterPresetRange('month', new Date(2026, 0, 15))).toEqual({
      from: new Date(2025, 11, 15),
      to: new Date(2026, 0, 15),
    })
  })

  it("should start Month on the earlier month's last day when it is shorter", () => {
    expect(getDateFilterPresetRange('month', new Date(2026, 2, 31)).from).toEqual(
      new Date(2026, 1, 28),
    )
  })
})

describe('matchesColumnFilter', () => {
  it('should match text the cell contains, in any case', () => {
    expect(matchesColumnFilter(acme.cells.name, { mode: 'string', text: ' HOTEL ' })).toBe(true)
    expect(matchesColumnFilter(acme.cells.name, { mode: 'string', text: 'inn' })).toBe(false)
  })

  it('should match a chosen category', () => {
    const filter = { mode: 'category', values: ['Failed', 'Parsing'] } as const

    expect(matchesColumnFilter(acme.cells.state, filter)).toBe(true)
    expect(matchesColumnFilter({ displayValue: 'Mapped' }, filter)).toBe(false)
  })

  it('should match dates from the start of the first day to the end of the last', () => {
    const filter = { mode: 'date', from: new Date(2026, 11, 1), to: new Date(2026, 11, 5) } as const

    expect(matchesColumnFilter(acme.cells.modified, filter)).toBe(true)
    expect(matchesColumnFilter(cedar.cells.modified, filter)).toBe(true)
    expect(
      matchesColumnFilter(
        { comparableValue: { stringValue: '2026-11-30T23:59:59' } },
        { mode: 'date', from: new Date(2026, 11, 1), to: null },
      ),
    ).toBe(false)
    expect(
      matchesColumnFilter(cedar.cells.modified, {
        mode: 'date',
        from: null,
        to: new Date(2026, 11, 4),
      }),
    ).toBe(false)
  })

  it('should not match a cell without a date when a date range is chosen', () => {
    expect(
      matchesColumnFilter(
        { displayValue: '' },
        { mode: 'date', from: new Date(2026, 0, 1), to: null },
      ),
    ).toBe(false)
  })

  it('should match the chosen boolean', () => {
    expect(matchesColumnFilter(birch.cells.onHold, { mode: 'boolean', value: true })).toBe(true)
    expect(matchesColumnFilter(acme.cells.onHold, { mode: 'boolean', value: true })).toBe(false)
  })

  it('should match every cell when nothing is chosen', () => {
    expect(matchesColumnFilter(undefined, { mode: 'category', values: [] })).toBe(true)
  })
})

describe('createRowFilter', () => {
  it('should be null when neither the search nor a filter leaves a row out', () => {
    expect(createRowFilter(columns, ' ', { state: { mode: 'category', values: [] } })).toBeNull()
  })

  it('should keep the rows that match the search and every filter', () => {
    // Arrange
    const systemUnderTest = createRowFilter(columns, 'lodge', {
      state: { mode: 'category', values: ['Parsing'] },
      onHold: { mode: 'boolean', value: false },
    })

    // Act
    const actual = rows.filter((r) => systemUnderTest?.(r))

    // Assert
    expect(ids(actual)).toEqual(['3'])
  })

  it("should ignore a filter on a column that isn't filterable", () => {
    const systemUnderTest = createRowFilter(columns, '', { notes: { mode: 'string', text: 'q3' } })

    expect(systemUnderTest).toBeNull()
  })

  it("should ignore a filter made for another filter mode than its column's, e.g. kept from before it changed", () => {
    const systemUnderTest = createRowFilter(columns, '', {
      name: { mode: 'boolean', value: true },
    })

    expect(systemUnderTest).toBeNull()
  })

  it('should keep the rows a text filter keeps when its column now has a pick of values', () => {
    // Arrange
    const systemUnderTest = createRowFilter(columns, '', {
      state: { mode: 'string', text: 'pars' },
    })

    // Act
    const actual = rows.filter((r) => systemUnderTest?.(r))

    // Assert
    expect(ids(actual)).toEqual(ids(rows.filter((r) => r.cells.state.displayValue === 'Parsing')))
    expect(actual.length).toBeGreaterThan(0)
  })
})

describe('getCategoryFilterOptions', () => {
  it('should offer the chosen values no cell shows after the ones the cells show, and list them', () => {
    // Act
    const actual = getCategoryFilterOptions(['Failed', 'Parsing'], {
      mode: 'category',
      values: ['Parsing', 'Unmapped Lines', 'On Hold'],
    })

    // Assert
    expect(actual).toEqual({
      options: ['Failed', 'Parsing', 'Unmapped Lines', 'On Hold'],
      absentValues: ['Unmapped Lines', 'On Hold'],
    })
  })

  it("should offer only the cells' values when nothing chosen is missing, or the filter isn't a category one", () => {
    const options = ['Failed', 'Parsing']

    expect(getCategoryFilterOptions(options, { mode: 'category', values: ['Failed'] })).toEqual({
      options,
      absentValues: [],
    })
    expect(getCategoryFilterOptions(options, { mode: 'string', text: 'On Hold' }).options).toEqual(
      options,
    )
    expect(getCategoryFilterOptions(options, undefined).absentValues).toEqual([])
  })
})

describe('filterTree', () => {
  // acme
  //   birch
  //     cedar
  const tree = [{ ...acme, childRows: [{ ...birch, childRows: [cedar] }] }]

  it('should keep a matching row with all its child rows', () => {
    const actual = filterTree(tree, (r) => r.id === '1')

    expect(actual.rows).toEqual(tree)
    expect(actual.ancestorRowIds).toEqual(new Set())
  })

  it('should keep the rows that lead to a match, with only those child rows, as ancestors', () => {
    // Arrange
    const otherChild = row('4', 'Dune Resorts', 'Parsing', '2026-12-01', false)
    const treeWithTwoChildren = [
      { ...acme, childRows: [{ ...birch, childRows: [cedar] }, otherChild] },
    ]

    // Act
    const actual = filterTree(treeWithTwoChildren, (r) => r.id === '3')

    // Assert
    expect(ids(actual.rows)).toEqual(['1'])
    expect(ids(actual.rows[0].childRows ?? [])).toEqual(['2'])
    expect(ids(actual.rows[0].childRows?.[0].childRows ?? [])).toEqual(['3'])
    expect(actual.ancestorRowIds).toEqual(new Set(['1', '2']))
  })

  it('should keep no row when none matches', () => {
    expect(filterTree(tree, () => false).rows).toEqual([])
  })
})

describe('getCategoryOptions', () => {
  it("should list each value once, child rows' too, in order, without blanks", () => {
    // Arrange
    const child = row('4', 'Dune Resorts', 'Mapped', '', false)
    const blank = row('5', 'Elm', '', '', false)
    const rowsWithChild = [{ ...acme, childRows: [child] }, birch, cedar, blank]

    // Act
    const actual = getCategoryOptions(rowsWithChild, 'state')

    // Assert
    expect(actual).toEqual(['Failed', 'Mapped', 'Parsing'])
  })
})

describe('getBooleanFilterOptions', () => {
  function lockRow(id: string, isLocked: boolean | null, childRows?: Array<TableRow>): TableRow {
    const cell =
      isLocked === null
        ? { displayValue: '' }
        : {
            displayValue: isLocked ? 'Locked' : 'Unlocked',
            comparableValue: { booleanValue: isLocked },
          }
    return { id, cells: { lock: cell }, childRows }
  }

  it("should offer true, then false, as the text the cells show, child rows' too", () => {
    const actual = getBooleanFilterOptions(
      [lockRow('1', null), lockRow('2', false, [lockRow('2a', true)])],
      'lock',
      undefined,
    )

    expect(actual).toEqual([
      { label: 'Locked', value: true },
      { label: 'Unlocked', value: false },
    ])
  })

  it('should leave out a value no cell has', () => {
    const actual = getBooleanFilterOptions([lockRow('1', false)], 'lock', undefined)

    expect(actual).toEqual([{ label: 'Unlocked', value: false }])
  })

  it('should keep the chosen value when no cell has it, as Yes or No', () => {
    const filter: ColumnFilter = { mode: 'boolean', value: true }

    const actual = getBooleanFilterOptions([lockRow('1', false)], 'lock', filter)

    expect(actual).toEqual([
      { label: 'Yes', value: true },
      { label: 'Unlocked', value: false },
    ])
  })
})

describe('getRowCountText', () => {
  it('should count the rows, and the rows shown of them when filtered', () => {
    expect(getRowCountText(1234, 1234, false)).toBe(`${(1234).toLocaleString()} rows`)
    expect(getRowCountText(1, 1, false)).toBe('1 row')
    expect(getRowCountText(3, 12, true)).toBe('3 of 12 rows')
    expect(getRowCountText(0, 1, true)).toBe('0 of 1 row')
  })
})
