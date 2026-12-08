import type { Component, InjectionKey, MaybeRef, Ref } from 'vue'

// Typed keys for values ancestors provide to vuescape components, so a provide and an inject that disagree on a key or
// its value's type fail to compile instead of silently falling back to the inject default.

// Whether VuescapeTable deep-watches its rows and columns; ReportLayoutRenderer provides it. The table's own deepWatch
// prop wins over it.
export const VuescapeTableDeepWatchKey: InjectionKey<boolean> = Symbol('VuescapeTable.deepWatch')

// A height (any CSS length, or a ref the ancestor updates) for VuescapeTable to use instead of filling the page. See
// VuescapeTable for when to provide it.
export const VuescapeTableScrollHeightKey: InjectionKey<MaybeRef<string>> = Symbol(
  'VuescapeTable.scrollHeight',
)

// Whether VuescapeTable starts scrolled all the way to the right, e.g. a report whose latest periods are its last
// columns, as the original Vuescape showed its reports. Defaults to the left.
export const VuescapeTableStartsAtRightKey: InjectionKey<boolean> = Symbol(
  'VuescapeTable.startsAtRight',
)

// Where VuescapeTable puts its search and row count instead of above itself: a CSS selector for an element an ancestor
// renders, e.g. TableTabs' row of tabs. Undefined while the ancestor has no such element.
export const VuescapeTableToolbarTargetKey: InjectionKey<Ref<string | undefined>> = Symbol(
  'VuescapeTable.toolbarTarget',
)

// What an ancestor puts at the end of TableTabs' row of tabs, after the shown table's search, e.g. its page's Refresh
// button. With it, TableTabs shows its row of tabs even for a single tab.
export const TableTabsRowEndKey: InjectionKey<Component> = Symbol('TableTabs.rowEnd')
