/**
 * Represents the payload for an invoke action: a request to the server that changes something, e.g. putting a file on
 * hold. The URL identifies both the operation and what it acts on, so there is no request body.
 */
export interface InvokeActionPayload {
  /** The URL to send the request to. */
  url: string

  /** The HTTP method of the request; post when not given. */
  method?: 'post' | 'delete' | null

  /** OPTIONAL question the user must confirm before the request is sent, e.g. "Put this file on hold?". */
  confirmMessage?: string | null
}
