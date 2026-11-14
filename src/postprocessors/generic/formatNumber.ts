function formatFixed(value: number): string {
  // Number.toFixed switches to exponential notation at 1e21.
  if (!Number.isFinite(value) || Math.abs(value) >= 1e21) {
    throw new RangeError('Value cannot be represented in fixed-point notation.')
  }

  const formatted = value.toFixed(3)
  return formatted === '-0.000' ? '0.000' : formatted
}

/**
 * Formats a coordinate in millimeters without validating motion safety.
 */
export function formatCoordinate(value: number): string {
  return formatFixed(value)
}

/**
 * Formats a positive feed in mm/min, rejecting feeds that round to zero.
 */
export function formatFeed(value: number): string {
  if (!(value > 0)) {
    throw new RangeError('Feed must be a positive finite number.')
  }

  const formatted = formatFixed(value)
  if (formatted === '0.000') {
    throw new RangeError('Feed rounds to zero at output precision.')
  }

  return formatted
}
