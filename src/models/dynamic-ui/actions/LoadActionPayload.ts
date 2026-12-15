/**
 * Represents the payload for a load action: where to get the content to show in place of what has none yet.
 */
export interface LoadActionPayload {
  /** The URL that returns the content, e.g. a deferred tab with its table (TableTab). */
  url: string
}
