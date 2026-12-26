import { describe, expect, it } from 'vitest'
import { createFacingPlan, emptyPlanningForm } from '../../src/features/facing/planning'

const parameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 2, depth: 2.5,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}
const planning = {
  initialX: '0', initialY: '0', initialZ: '10', initialConfirmed: true, accessVerified: true,
}

describe('facing planning', () => {
  it('uses the real generator without requiring resource limit inputs', () => {
    const result = createFacingPlan(parameters, planning)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.plan.toolpath.moves).toHaveLength(55)
  })
  it('rejects unknown positions and missing confirmation', () => {
    expect(createFacingPlan(parameters, emptyPlanningForm).ok).toBe(false)
    expect(createFacingPlan(parameters, { ...planning, initialConfirmed: false }).ok).toBe(false)
  })

  it.each([
    [{ height: 1995, stepover: 1, depth: 1 }, { height: 1996, stepover: 1, depth: 1 }],
    [{ height: 1, stepover: 4, depth: 1000 }, { height: 1, stepover: 4, depth: 1001 }],
    [{ height: 8, depth: 624 }, { height: 8, depth: 625 }],
  ])('enforces internal scanline, depth pass and move limits', (allowed, exceeded) => {
    expect(createFacingPlan({ ...parameters, ...allowed }, planning).ok).toBe(true)
    const result = createFacingPlan({ ...parameters, ...exceeded }, planning)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toContain('画面処理上限')
  })
})
