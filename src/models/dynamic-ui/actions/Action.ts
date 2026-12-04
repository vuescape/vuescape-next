import type { DownloadAction } from './DownloadAction'
import type { InvokeAction } from './InvokeAction'
import type { NavigationAction } from './NavigationAction'
import type { NoAction } from './NoAction'
import type { SelectNavigationAction } from './SelectNavigationAction'

/**
 * Represents an action that can be a SelectNavigationAction, NavigationAction, DownloadAction, InvokeAction or
 * NoAction.
 */
export type Action =
  | SelectNavigationAction
  | NavigationAction
  | DownloadAction
  | InvokeAction
  | NoAction
