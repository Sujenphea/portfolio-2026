/**
 * Format a 0-100 progress value as a zero-padded 3-digit string ("000"-"100").
 * Clamps out-of-range input and rounds to the nearest integer.
 */
export function formatProgress(value: number): string {
  const clamped = Math.max(0, Math.min(100, value))
  return String(Math.round(clamped)).padStart(3, "0")
}
