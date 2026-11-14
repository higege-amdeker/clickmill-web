import { describe, expect, it } from 'vitest'
import { emptyFacingForm, validateFacingForm } from '../../src/features/facing/facingForm'

const valid = {
  width: '20', height: '10', toolDiameter: '4', stepover: '2', depth: '2.5',
  stepdown: '1', safeZ: '10', retractZ: '5', feedXY: '300', feedZ: '100', spindleRPM: '8000',
}

describe('facing form validation', () => {
  it('parses valid strings without modifying them', () => {
    const before = { ...valid }
    expect(validateFacingForm(valid)).toMatchObject({ ok: true, parameters: { width: 20, depth: 2.5 } })
    expect(valid).toEqual(before)
  })

  it('rejects empty, nondecimal and nonfinite values instead of converting them to zero', () => {
    expect(validateFacingForm(emptyFacingForm).ok).toBe(false)
    for (const text of ['', ' ', 'abc', 'Infinity', 'NaN', '0x10', '1e999']) {
      const result = validateFacingForm({ ...valid, width: text })
      expect(result).toMatchObject({ ok: false, errors: { width: expect.any(String) } })
    }
  })

  it('reuses domain constraints for stepover and clearance', () => {
    expect(validateFacingForm({ ...valid, stepover: '5', safeZ: '2' }))
      .toMatchObject({ ok: false, errors: { stepover: expect.any(String), safeZ: expect.any(String) } })
  })
})
