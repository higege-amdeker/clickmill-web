import { describe, expect, it } from 'vitest'
import { formatCoordinate, formatFeed, formatSpindleSpeed } from '../../../src/postprocessors/generic/formatNumber'

describe('formatCoordinate', () => {
  it.each([
    [1.2, '1.200'],
    [-1.2, '-1.200'],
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

  it('uses a decimal point independently of locale formatting', () => {
    const original = Number.prototype.toLocaleString
    Number.prototype.toLocaleString = () => '1,200'
    try {
      expect(formatCoordinate(1.2)).toBe('1.200')
      expect(formatFeed(12.5)).toBe('12.500')
    } finally {
      Number.prototype.toLocaleString = original
    }
  })
})

describe('formatFeed', () => {
  it.each([
    [300, '300.000'],
    [12.5, '12.500'],
    [12.3456, '12.346'],
    [0.0006, '0.001'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatFeed(value)).toBe(expected)
  })

  describe('formatSpindleSpeed', () => {
    it.each([[1, '1'], [12000, '12000']])('formats %s as %s', (value, expected) => {
      expect(formatSpindleSpeed(value)).toBe(expected)
    })

    it.each([0, -1, 1.5, NaN, Infinity, -Infinity, 1e21, Number.MAX_SAFE_INTEGER + 1])(
      'rejects invalid or unrepresentable spindle speed %s',
      (value) => {
        expect(() => formatSpindleSpeed(value)).toThrow(RangeError)
      },
    )
  })

  it.each([NaN, Infinity, -Infinity, 0, -0, -1, 0.0001, 1e21])(
    'rejects invalid or unrepresentable feed %s',
    (value) => {
      expect(() => formatFeed(value)).toThrow(RangeError)
    },
  )
})
