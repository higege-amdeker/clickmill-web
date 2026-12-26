import { describe, expect, it } from 'vitest'
import { createFacingPlan } from '../../src/features/facing/planning'

const parameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 2, depth: 2.5,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}
describe('facing planning', () => {
  it('uses the real generator without requiring processing limit inputs', () => {
    const result = createFacingPlan(parameters)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.plan.toolpath.moves).toHaveLength(55)
  })
  it('rejects invalid machining parameters', () => {
    expect(createFacingPlan({ ...parameters, width: 0 }).ok).toBe(false)
  })

  it.each([
    { height: 2000, stepover: 1, depth: 3, stepdown: 1 },
    { height: 5, stepover: 4, depth: 1001, stepdown: 1 },
    { height: 400, stepover: 4, depth: 100, stepdown: 1 },
  ])('generates paths beyond the former screen-processing limits: %o', (overrides) => {
    const result = createFacingPlan({ ...parameters, ...overrides })
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected toolpath generation to succeed.')
    expect(result.plan.toolpath.moves.length).toBeGreaterThan(10000)
  })
})
