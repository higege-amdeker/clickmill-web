import { describe, expect, it } from 'vitest'
import { sanitizeNcFileName } from '../../../src/postprocessors/generic/sanitizeNcFileName'

describe('sanitizeNcFileName', () => {
  it.each([
    ['part', 'part.nc'],
    ['part.nc', 'part.nc'],
    ['part.NC', 'part.nc'],
    ['work piece', 'work piece.nc'],
    ['加工', '加工.nc'],
  ])('converts %s to %s', (input, expected) => {
    expect(sanitizeNcFileName(input)).toBe(expected)
  })

  it.each([
    '', ' ', '.', '..', '.nc', '../part', '..\\part', 'folder/part',
    'folder\\part', '/part', 'C:part', 'part:name', 'part*',
    'part?', 'part"', 'part<', 'part>', 'part|', 'part.',
    'part ', 'part\u0000', 'part\u007f', 'CON', 'con.txt',
    'PRN.nc', 'aux', 'NUL', 'COM1', 'LPT9.txt', 'COM¹', 'CONIN$',
    'x'.repeat(253), '加工'.repeat(43), '\ud800',
  ])('rejects unsafe filename %s', (input) => {
    expect(() => sanitizeNcFileName(input)).toThrow()
  })
})
