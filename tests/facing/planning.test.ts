import { describe, expect, it } from 'vitest'
import { createFacingPlan, emptyPlanningForm } from '../../src/features/facing/planning'

const parameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 2, depth: 2.5,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}
const planning = {
  initialX: '0', initialY: '0', initialZ: '10', maxScanlines: '100',
  maxDepthPasses: '100', maxMoves: '1000', initialConfirmed: true, accessVerified: true,
}

describe('facing planning', () => {
  it('uses the real generator when an initial state and explicit limits are provided', () => {
    const result = createFacingPlan(parameters, planning)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.plan.toolpath.moves).toHaveLength(55)
  })
  it('rejects unknown positions, missing confirmation and excessive limits', () => {
    expect(createFacingPlan(parameters, emptyPlanningForm).ok).toBe(false)
    expect(createFacingPlan(parameters, { ...planning, initialConfirmed: false }).ok).toBe(false)
    expect(createFacingPlan(parameters, { ...planning, maxMoves: '10001' }).ok).toBe(false)
  })
})
