
/**
 * Represents the severity levels for a badge component.
 * 
 * The `BadgeSeverity` type can be one of the following string values:
 * - `'secondary'`: Indicates a secondary level of importance.
 * - `'info'`: Indicates informational content.
 * - `'success'`: Indicates a successful operation or status.
 * - `'warn'`: Indicates a warning that requires attention.
 * - `'danger'`: Indicates a dangerous or error state.
 * - `'contrast'`: Indicates to display using high contrast such as black and white.
 * - `'none'` or `null`: Indicates no severity level. Will default to 'contrast'. vuescape-dotnet's BadgeSeverity.None
 *   is sent as 'none'.
 */
export type BadgeSeverity =
  | 'secondary'
  | 'info'
  | 'success'
  | 'warn'
  | 'danger'
  | 'contrast'
  | 'none'
  | null
