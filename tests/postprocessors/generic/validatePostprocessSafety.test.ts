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
  it('accepts the toolpath with only an explicit initial position', () => {
    expect(validatePostprocessSafety(input())).toEqual({ ok: true })
  })

  it('rejects unknown, unconfirmed, nonfinite or incorrectly framed initial positions', () => {
    expect(issueCodes(input({ safety: undefined }))).toContain('initial-position-unverified')
    const unconfirmed: PostprocessSafetyContext = {
      initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 10 }, confirmed: false },
    }
    const nonfinite: PostprocessSafetyContext = {
      initialPosition: { coordinateSystem: 'work', position: { x: NaN, y: 0, z: 10 }, confirmed: true },
    }
    expect(issueCodes(input({ safety: unconfirmed }))).toContain('initial-position-unverified')
    expect(issueCodes(input({ safety: nonfinite }))).toContain('initial-position-invalid')
  })

  it('checks the first rapid and rejects simultaneous XY/Z and low rapid moves', () => {
    expect(issueCodes(input({ toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 9 }) }))).toContain('rapid-simultaneous-axes')
    expect(issueCodes(input({
      safety: { ...safety, initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 4 }, confirmed: true } },
      toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 4 }),
    }))).toContain('rapid-below-retract')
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

  it('rejects collapsed motion and unrepresentable final depth', () => {
    expect(issueCodes(input({ toolpath: toolpath(
      { kind: 'linear', x: 0.0001, y: 0, z: 10, feedRate: 1 },
    ) }))).toContain('quantized-move-collapsed')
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

  it('requires final safe height and a cut at the requested final depth', () => {
    expect(issueCodes(input({ toolpath: toolpath(...moves.slice(0, 3)) }))).toContain('final-height-insufficient')
    expect(issueCodes(input({ toolpath: toolpath(moves[0], moves[1], moves[3]) }))).toContain('final-depth-not-cut')
  })

  it('rejects the generated initial XY and Z rapid from a higher start', () => {
    const generated = generateFacingToolpath(parameters, {
      initialState: { x: 0, y: 0, z: 15, accessVerified: true },
      limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
    })
    expect(generated.ok).toBe(true)
    if (!generated.ok) throw new Error('Expected generated path.')
    const initialPosition = { coordinateSystem: 'work' as const, position: { x: 0, y: 0, z: 15 }, confirmed: true }
    expect(issueCodes(input({ toolpath: generated.toolpath, safety: { initialPosition } }))).toContain('rapid-simultaneous-axes')
  })

  it('preserves inputs and returns deterministic diagnostics', () => {
    const value = input()
    const before = structuredClone(value)
    expect(validatePostprocessSafety(value)).toEqual(validatePostprocessSafety(value))
    expect(value).toEqual(before)
  })
})
