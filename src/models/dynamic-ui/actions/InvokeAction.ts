import type { InvokeActionPayload } from './InvokeActionPayload'

/**
 * Represents an action that sends a request to the server to change something, after which the page shows the
 * result (the host reloads what it shows).
 */
export interface InvokeAction {
  /** The type of action, which is always 'action.invoke' in order to identify this type. */
  typeName: 'action.invoke'

  /** The payload containing the request's details. */
  payload: InvokeActionPayload
}
