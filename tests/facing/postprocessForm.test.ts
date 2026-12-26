import { describe, expect, it } from 'vitest'
import { createFacingPlan } from '../../src/features/facing/planning'
import { emptyPostprocessForm, generateNc } from '../../src/features/facing/postprocessForm'

const parameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 2, depth: 2.5,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}

function plan() {
  const result = createFacingPlan(parameters)
  if (!result.ok) throw new Error('Expected plan.')
  return result.plan
}

describe('postprocessor form integration', () => {
  it('generates NC without extra spindle confirmations', () => {
    const value = emptyPostprocessForm()
    value.fileName = 'part'
    const result = generateNc(plan(), value)
    expect(result).toMatchObject({ ok: true, fileName: 'part.nc', ncText: expect.not.stringMatching(/(?:^|\s)(?:S\d+|M3|M5)(?:\s|$)/) })
  })

  it('outputs spindle commands when the checkbox is enabled without extra confirmations', () => {
    const value = emptyPostprocessForm()
    value.spindleOn = true
    value.fileName = 'part'
    const result = generateNc(plan(), value)
    expect(result).toMatchObject({
      ok: true,
      fileName: 'part.nc',
      ncText: expect.stringContaining('S8000 M3'),
    })
    if (result.ok) expect(result.ncText).toContain('M5\nM2\n')
  })
})
