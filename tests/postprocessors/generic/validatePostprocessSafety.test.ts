import { describe, expect, it } from 'vitest'
import type { FacingParameters } from '../../../src/domain/models/FacingParameters'
import type { Toolpath, ToolpathMove } from '../../../src/domain/models/Toolpath'
import { generateFacingToolpath } from '../../../src/domain/facing/generateFacingToolpath'
import type { PostprocessSafetyContext, PostprocessSafetyInput } from '../../../src/postprocessors/generic/safetyTypes'
import { validatePostprocessSafety } from '../../../src/postprocessors/generic/validatePostprocessSafety'

const parameters: FacingParameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 4, depth: 1,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}

const safety: PostprocessSafetyContext = {
  initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 10 }, confirmed: true },
  workEnvelope: { min: { x: -10, y: -10, z: -5 }, max: { x: 30, y: 20, z: 20 } },
  rapidEnvelope: { min: { x: -10, y: -10, z: 5 }, max: { x: 30, y: 20, z: 20 } },
  machineLimits: { min: { x: 0, y: 0, z: 0 }, max: { x: 200, y: 200, z: 200 } },
  workToMachine: { kind: 'translation', offset: { x: 100, y: 100, z: 100 }, confirmed: true },
  confirmations: {
    workEnvelope: true, externalTravel: true, fixtureClearance: true,
    rapidClearance: true, retractArea: true, workOffset: true, toolLength: true, machineLimits: true,
  },
}

const moves: readonly ToolpathMove[] = [
  { kind: 'rapid', x: -2, y: -2, z: 10 },
  { kind: 'linear', x: -2, y: -2, z: -1, feedRate: 100 },
  { kind: 'linear', x: 22, y: -2, z: -1, feedRate: 300 },
  { kind: 'linear', x: 22, y: -2, z: 10, feedRate: 100 },
]

const input = (overrides: Partial<PostprocessSafetyInput> = {}): PostprocessSafetyInput => ({
  parameters, safety, toolpath: { moves }, ...overrides,
})

const issueCodes = (value: PostprocessSafetyInput): readonly string[] => {
  const result = validatePostprocessSafety(value)
  return result.ok ? [] : result.issues.map((issue) => issue.code)
}

const toolpath = (...items: ToolpathMove[]): Toolpath => ({ moves: items })

describe('validatePostprocessSafety', () => {
  it('accepts a fully specified example without claiming machine safety', () => {
    expect(validatePostprocessSafety(input())).toEqual({ ok: true })
  })

  it('rejects unknown, unconfirmed, nonfinite or incorrectly framed initial positions', () => {
    expect(issueCodes(input({ safety: undefined }))).toContain('initial-position-unverified')
    expect(issueCodes(input({ safety: { ...safety, initialPosition: { ...safety.initialPosition!, confirmed: false } } }))).toContain('initial-position-unverified')
    expect(issueCodes(input({ safety: { ...safety, initialPosition: { coordinateSystem: 'work', position: { x: NaN, y: 0, z: 10 }, confirmed: true } } }))).toContain('initial-position-invalid')
  })

  it('checks the first rapid and rejects simultaneous XY/Z and low XY moves', () => {
    expect(issueCodes(input({ toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 9 }) }))).toContain('rapid-simultaneous-axes')
    expect(issueCodes(input({
      safety: { ...safety, initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 4 }, confirmed: true } },
      toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 4 }),
    }))).toContain('rapid-below-retract')
  })

  it('rejects missing fixture, travel, coordinate and compensation confirmations', () => {
    for (const field of ['fixtureClearance', 'externalTravel', 'workOffset', 'toolLength', 'machineLimits', 'rapidClearance', 'retractArea', 'workEnvelope'] as const) {
      expect(issueCodes(input({ safety: { ...safety, confirmations: { ...safety.confirmations!, [field]: false } } }))).toContain('confirmation-missing')
    }
    expect(issueCodes(input({ safety: { ...safety, workToMachine: undefined } }))).toContain('machine-transform-unverified')
    expect(issueCodes(input({ safety: { ...safety, rapidEnvelope: undefined } }))).toContain('bounds-invalid')
  })

  it('checks every endpoint and the inclusive work and machine bounds', () => {
    expect(validatePostprocessSafety(input())).toEqual({ ok: true })
    const limitedSafety = { ...safety, workEnvelope: { min: { x: -2, y: -2, z: -1 }, max: { x: 22, y: 20, z: 10 } } }
    expect(validatePostprocessSafety(input({ safety: limitedSafety }))).toEqual({ ok: true })
    expect(issueCodes(input({ safety: { ...limitedSafety, workEnvelope: { ...limitedSafety.workEnvelope, max: { x: 21.999, y: 20, z: 10 } } } }))).toContain('work-envelope-exceeded')
    expect(issueCodes(input({ safety: { ...safety, machineLimits: { min: { x: 0, y: 0, z: 0 }, max: { x: 121.999, y: 200, z: 200 } } } }))).toContain('machine-limits-exceeded')
  })

  it('rejects nonfinite coordinates, invalid feed, and simultaneous linear axes', () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(issueCodes(input({ toolpath: toolpath({ kind: 'linear', x: value, y: 0, z: 10, feedRate: 1 }) }))).toContain('coordinate-invalid')
    }
    for (const feedRate of [0, -1, NaN, Infinity, 0.0001]) {
      expect(issueCodes(input({ toolpath: toolpath({ kind: 'linear', x: 1, y: 0, z: 10, feedRate }) }))).toContain('feed-invalid')
    }
    expect(issueCodes(input({ toolpath: toolpath({ kind: 'linear', x: 1, y: 0, z: 9, feedRate: 100 }) }))).toContain('linear-simultaneous-axes')
  })

  it('rejects collapsed motion, rounded boundary violations, and unrepresentable final depth', () => {
    expect(issueCodes(input({ toolpath: toolpath(
      { kind: 'linear', x: 0.0001, y: 0, z: 10, feedRate: 1 },
    ) }))).toContain('quantized-move-collapsed')
    const boundary = { ...safety, workEnvelope: { min: { x: -10, y: -10, z: -5 }, max: { x: 21.9996, y: 20, z: 20 } } }
    expect(issueCodes(input({ safety: boundary, toolpath: toolpath(
      ...moves.slice(0, 2),
      { kind: 'linear', x: 21.9996, y: -2, z: -1, feedRate: 300 },
      { kind: 'linear', x: 21.9996, y: -2, z: 10, feedRate: 100 },
    ) }))).toContain('quantized-work-envelope-exceeded')
    expect(issueCodes(input({ parameters: { ...parameters, depth: 1.0001 } }))).toContain('depth-unrepresentable')
  })

  it('rechecks rapid clearance against the actual initial position after rounding', () => {
    const result = issueCodes(input({
      parameters: { ...parameters, retractZ: 5.0004 },
      safety: { ...safety, initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 5.0004 }, confirmed: true } },
      toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 5.0004 }),
    }))
    expect(result).toContain('quantized-rapid-below-retract')
    expect(result).toContain('quantized-rapid-simultaneous-axes')
  })

  it('checks every segment and includes the failing move index', () => {
    const result = validatePostprocessSafety(input({
      toolpath: toolpath(
        ...moves.slice(0, 3),
        { kind: 'linear', x: 23, y: -2, z: -1, feedRate: 300 },
        { kind: 'linear', x: 23, y: -2, z: 10, feedRate: 100 },
      ),
    }))
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('Expected validation failure.')
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: 'facing-range-exceeded',
      moveIndex: 3,
      position: { x: 23, y: -2, z: -1 },
    }))
  })

  it('does not round away a machine-limit violation during coordinate translation', () => {
    const result = validatePostprocessSafety(input({
      safety: {
        ...safety,
        initialPosition: { coordinateSystem: 'work', position: { x: 1e-15, y: 0, z: 10 }, confirmed: true },
        machineLimits: { min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 200, z: 200 } },
      },
    }))
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('Expected validation failure.')
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: 'machine-limits-exceeded',
      position: { x: 1e-15, y: 0, z: 10 },
    }))
  })

  it('requires final safe height and a cut at the requested final depth', () => {
    expect(issueCodes(input({ toolpath: toolpath(...moves.slice(0, 3)) }))).toContain('final-height-insufficient')
    expect(issueCodes(input({ toolpath: toolpath(moves[0], moves[1], moves[3]) }))).toContain('final-depth-not-cut')
  })

  it('rejects the existing generator initial XY and Z rapid from a higher start', () => {
    const generated = generateFacingToolpath(parameters, {
      initialState: { x: 0, y: 0, z: 15, accessVerified: true },
      limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
    })
    expect(generated.ok).toBe(true)
    if (!generated.ok) throw new Error('Expected generated path.')
    const initialPosition = { coordinateSystem: 'work' as const, position: { x: 0, y: 0, z: 15 }, confirmed: true }
    expect(issueCodes(input({ toolpath: generated.toolpath, safety: { ...safety, initialPosition } }))).toContain('rapid-simultaneous-axes')
  })

  it('preserves inputs and returns deterministic diagnostics', () => {
    const value = input()
    const before = structuredClone(value)
    expect(validatePostprocessSafety(value)).toEqual(validatePostprocessSafety(value))
    expect(value).toEqual(before)
  })
})
