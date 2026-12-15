import type { DownloadAction } from './DownloadAction'
import type { InvokeAction } from './InvokeAction'
import type { LoadAction } from './LoadAction'
import type { NavigationAction } from './NavigationAction'
import type { NoAction } from './NoAction'
import type { SelectNavigationAction } from './SelectNavigationAction'

/**
 * Represents an action that can be a SelectNavigationAction, NavigationAction, DownloadAction, InvokeAction, LoadAction
 * or NoAction.
 */
export type Action =
  | SelectNavigationAction
  | NavigationAction
  | DownloadAction
  | InvokeAction
  | LoadAction
  | NoAction
