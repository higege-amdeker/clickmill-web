import { describe, expect, it } from 'vitest'
import { formatCoordinate, formatFeed } from '../../../src/postprocessors/generic/formatNumber'

describe('formatCoordinate', () => {
  it.each([
    [1.2, '1.200'],
    [-2, '-2.000'],
    [0, '0.000'],
    [-0, '0.000'],
    [-0.0001, '0.000'],
    [-0.0006, '-0.001'],
    [12.3456, '12.346'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatCoordinate(value)).toBe(expected)
  })

  it.each([NaN, Infinity, -Infinity, 1e21, -1e21])('rejects %s', (value) => {
    expect(() => formatCoordinate(value)).toThrow(RangeError)
  })
})

describe('formatFeed', () => {
  it.each([
    [300, '300.000'],
    [12.3456, '12.346'],
    [0.0006, '0.001'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatFeed(value)).toBe(expected)
  })

  it.each([NaN, Infinity, -Infinity, 0, -0, -1, 0.0001, 1e21])(
    'rejects invalid or unrepresentable feed %s',
    (value) => {
      expect(() => formatFeed(value)).toThrow(RangeError)
    },
  )
})
