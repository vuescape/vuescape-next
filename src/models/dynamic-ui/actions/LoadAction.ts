import type { LoadActionPayload } from './LoadActionPayload'

/**
 * Represents an action that loads content to show in place, e.g. a deferred tab's table, without leaving the page. The
 * component that shows the content carries it out (e.g. TableTabs, for a tab's onSelectAction), getting the content
 * from the host (LoadActionHandlerKey), which calls its API with its authorization.
 */
export interface LoadAction {
  /** The type of action, which is always 'action.load' in order to identify this type. */
  typeName: 'action.load'

  /** The payload naming where to get the content. */
  payload: LoadActionPayload
}
