import type { TableAppearance } from '../dynamic-ui/TableAppearance'
import type { TableColumn } from '../dynamic-ui/TableColumn'
import type { TableRow } from '../dynamic-ui/TableRow'

/**
 * Interface representing the properties for a table component.
 */
/**
 * Interface representing the properties for the VuescapeTable component.
 */
export interface VuescapeTableProps {
  /**
   * The unique identifier for the table.
   */
  id: string

  /**
   * An array of objects representing the columns of the table.
   */
  columns: Array<TableColumn>

  /**
   * An array of objects representing the rows of the table.
   */
  rows: Array<TableRow>

  /**
   * The rows of the table's header, top to bottom, e.g. a row of group headings above the columns' headings. Their
   * cells are keyed by column id, like a row's, and can span columns. The bottom row's cells hold the columns' sort
   * controls. Child rows are not shown.
   * Undefined or null: one row of the columns' (deprecated) headerText, or none when no column has any. An empty array:
   * no header.
   */
  headerRows?: Array<TableRow> | null

  /**
   * Rows shown below the table's rows, e.g. totals, which stay in place when the rows scroll or are sorted.
   * Their cells are keyed by column id, like a row's, and can span columns. Child rows are not shown.
   */
  footerRows?: Array<TableRow>

  /**
   * Notes shown as text below the table, top to bottom, e.g. how to read its numbers. They are not part of the table:
   * they don't stay in place when the rows scroll. Undefined, null or empty: no notes.
   */
  footnotes?: Array<string> | null

  /**
   * How the table looks as a whole, e.g. its borders.
   * Undefined or null: striped rows with a line around every cell.
   */
  appearance?: TableAppearance | null

  /**
   * Whether the table has a search box above it. A row matches when each word searched for is in one of its cells'
   * shown values, in any case. The search, like the columns' filters (TableColumn.isFilterable), applies to the rows
   * the table has, with a count of the rows it shows.
   * Undefined or null: no search box.
   */
  isSearchable?: boolean | null

  /**
   * The initial scroll position of the table.
   * @default 0
   */
  initialScrollPosition?: number

  /**
   * Whether to use deep watching for prop changes.
   * Set to false for large datasets to improve performance.
   * @default true
   */
  deepWatch?: boolean
}
