export interface TableColumn {
  /**
   * Identifier of a column if field property is not defined.
   */
  id: string
  /**
   * Type of data. It's value is related to PrimeVue.filterMatchModeOptions config.
   */
  dataType?: 'date' | 'numeric' | 'boolean' | string | undefined
  /**
   * Defines if a column is sortable.
   */
  isSortable?: boolean | undefined
  /**
   * Defines the sort mode for the column.
   */
  sortMode?: 'single' | 'multiple' | undefined
  /**
   * Whether the column has a filter in the table's header, below the columns' headings.
   */
  isFilterable?: boolean | undefined
  /**
   * How a filterable column filters: 'string', text its cells' shown values contain; 'category', a pick of the values
   * its cells show; 'date', a range of days, read from its cells' comparable date or ISO 8601 comparable text;
   * 'boolean', yes or no, read from its cells' comparable boolean. A column the user has a 'string' or 'category'
   * filter in keeps that one when new rows come with the other.
   * Undefined: 'string'.
   */
  filterMode?: 'string' | 'category' | 'date' | 'boolean' | undefined
  /**
   * Header text of the column.
   * @deprecated Use the table's headerRows. The table makes its header row from these only when it has no headerRows.
   */
  headerText?: string | undefined
  /**
   * Footer text of the column.
   * @deprecated Use the table's footerRows.
   */
  footerText?: string | undefined
  /**
   * Inline style of header, body and footer cells.
   */
  style?: Record<string, string> | undefined
  /**
   * Style class of header, body and footer cells.
   */
  cssClass?: any
  /**
   * Inline style of the column header.
   */
  headerStyle?: any
  /**
   * Style class of the column header.
   */
  cssHeaderClass?: any
  /**
   * Inline style of the column body.
   */
  bodyStyle?: any
  /**
   * Style class of the column body.
   */
  cssBodyClass?: any
  /**
   * Inline style of the column footer.
   */
  footerStyle?: any
  /**
   * Style class of the column footer.
   */
  cssFooterClass?: any
  /**
   * Number of columns to span for grouping.
   * @deprecated Use the table's headerRows, whose cells span columns (TableCell.colspan).
   */
  colspan?: number | undefined
  /**
   * Number of rows to span for grouping.
   * @deprecated Use the table's headerRows.
   */
  rowspan?: number | undefined
  /**
   * Whether the column is fixed in horizontal scrolling.
   */
  isFrozen?: boolean | undefined
  /**
   * Position of a frozen column, valid values are left and right.
   */
  alignFrozen?: 'left' | 'right' | undefined
  /**
   * Whether the column is rendered.
   */
  isHidden?: boolean | undefined
}
