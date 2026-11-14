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
  it('fails with missing machine data without guessing confirmation', () => {
    const result = generateNc(plan(), emptyPostprocessForm())
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.length).toBeGreaterThan(0)
  })

  it('passes explicit setup and operator declarations to the real postprocessor', () => {
    const value = emptyPostprocessForm()
    value.workEnvelope = { min: { x: '-10', y: '-10', z: '-5' }, max: { x: '30', y: '20', z: '20' } }
    value.rapidEnvelope = { min: { x: '-10', y: '-10', z: '5' }, max: { x: '30', y: '20', z: '20' } }
    value.machineLimits = { min: { x: '0', y: '0', z: '0' }, max: { x: '200', y: '200', z: '200' } }
    value.offset = { x: '100', y: '100', z: '100' }
    value.transformConfirmed = true
    value.confirmations = {
      workEnvelope: true, externalTravel: true, fixtureClearance: true, rapidClearance: true,
      retractArea: true, workOffset: true, toolLength: true, machineLimits: true,
    }
    value.controller = { G21: true, G90: true, G17: true, G0: true, G1: true, M2: true }
    value.readinessProcedureConfirmed = true
    value.externalManagementConfirmed = true
    value.fileName = 'part'
    const result = generateNc(plan(), value)
    expect(result).toMatchObject({ ok: true, fileName: 'part.nc', ncText: expect.stringContaining('G21 G90 G17') })
  })
})
