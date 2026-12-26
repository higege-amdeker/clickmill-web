import { describe, expect, it } from 'vitest'
import { createFacingPlan } from '../../src/features/facing/planning'
import { emptyPostprocessForm, generateNc } from '../../src/features/facing/postprocessForm'

const parameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 2, depth: 2.5,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}

function plan() {
  const result = createFacingPlan(parameters, {
    initialX: '0', initialY: '0', initialZ: '10', maxScanlines: '100',
    maxDepthPasses: '100', maxMoves: '1000', initialConfirmed: true, accessVerified: true,
  })
  if (!result.ok) throw new Error('Expected plan.')
  return result.plan
}

describe('postprocessor form integration', () => {
  it('requires controller and spindle declarations before generating NC', () => {
    const value = emptyPostprocessForm()
    value.fileName = 'part'
    const result = generateNc(plan(), value)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toContainEqual(expect.stringContaining('制御装置'))
      expect(result.errors).toContainEqual(expect.stringContaining('主軸'))
    }
  })

  it('generates NC without machine setup declarations', () => {
    const value = emptyPostprocessForm()
    value.controller = { G21: true, G90: true, G17: true, G0: true, G1: true, M2: true }
    value.readinessProcedureConfirmed = true
    value.externalManagementConfirmed = true
    value.fileName = 'part'
    const result = generateNc(plan(), value)
    expect(result).toMatchObject({ ok: true, fileName: 'part.nc', ncText: expect.stringContaining('G21 G90 G17') })
  })
})
