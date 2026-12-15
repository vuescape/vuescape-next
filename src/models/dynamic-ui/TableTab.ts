import type { Action } from '../dynamic-ui/actions/Action'
import type { TableComponent } from '../dynamic-ui/pane-components/TableComponent'
import type { Tab } from './Tab'

/**
 * Represents a tab that displays a table component when active.
 *
 * @extends Tab
 */
export interface TableTab extends Tab {
  /**
   * The table component that this tab will display when active.
   */
  table?: TableComponent

  /**
   * The action to perform when this tab is selected. A deferred tab (one without a table) uses it to
   * load its content: a load action (LoadAction) whose URL returns this tab with its table, which
   * TableTabs shows in place, keeping the other tabs as they are; or e.g. a navigation to the route
   * that renders the report with this tab's table.
   *
   * A load action is performed every time the tab is selected. Give it to the tab sent with its table too
   * (the one shown first), so its rows also load again when the user comes back to it: without one, a tab
   * keeps the table it was sent with.
   */
  onSelectAction?: Action
}
