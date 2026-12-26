import { describe, expect, it } from 'vitest'
import type { FacingParameters } from '../../../src/domain/models/FacingParameters'
import type { Toolpath, ToolpathMove } from '../../../src/domain/models/Toolpath'
import { generateFacingToolpath } from '../../../src/domain/facing/generateFacingToolpath'
import type { PostprocessSafetyInput } from '../../../src/postprocessors/generic/safetyTypes'
import { validatePostprocessSafety } from '../../../src/postprocessors/generic/validatePostprocessSafety'

const parameters: FacingParameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 4, depth: 1,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}

const moves: readonly ToolpathMove[] = [
  { kind: 'rapid', x: -2, y: -2, z: 10 },
  { kind: 'linear', x: -2, y: -2, z: -1, feedRate: 100 },
  { kind: 'linear', x: 22, y: -2, z: -1, feedRate: 300 },
  { kind: 'linear', x: 22, y: -2, z: 10, feedRate: 100 },
]

const input = (overrides: Partial<PostprocessSafetyInput> = {}): PostprocessSafetyInput => ({
  parameters, toolpath: { moves }, ...overrides,
})

const issueCodes = (value: PostprocessSafetyInput): readonly string[] => {
  const result = validatePostprocessSafety(value)
  return result.ok ? [] : result.issues.map((issue) => issue.code)
}

const toolpath = (...items: ToolpathMove[]): Toolpath => ({ moves: items })

describe('validatePostprocessSafety', () => {
  it('validates a path without requiring an initial machine position', () => {
    expect(validatePostprocessSafety(input())).toEqual({ ok: true })
  })

  it('does not validate simultaneous or downward movement from the unknown start', () => {
    const codes = issueCodes(input({
      toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 9 }),
    }))
    expect(codes).not.toContain('rapid-simultaneous-axes')
    expect(codes).not.toContain('rapid-downward')
  })

  it('still validates rapid endpoint height and known subsequent rapid segments', () => {
    expect(issueCodes(input({
      toolpath: toolpath({ kind: 'rapid', x: 1, y: 0, z: 4 }),
    }))).toContain('rapid-below-retract')

    const invalidMoves = [
      moves[0],
      { kind: 'rapid', x: 0, y: 0, z: 9 } as const,
      ...moves.slice(2),
    ]
    const codes = issueCodes(input({ toolpath: toolpath(...invalidMoves) }))
    expect(codes).toContain('rapid-simultaneous-axes')
    expect(codes).toContain('rapid-downward')
  })

  it('rejects nonfinite coordinates, invalid feed, and simultaneous linear axes', () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(issueCodes(input({ toolpath: toolpath({ kind: 'rapid', x: value, y: 0, z: 10 }) }))).toContain('coordinate-invalid')
    }
    for (const feedRate of [0, -1, NaN, Infinity, 0.0001]) {
      expect(issueCodes(input({ toolpath: toolpath(
        moves[0],
        { kind: 'linear', x: 1, y: 0, z: 9, feedRate },
      ) }))).toContain('feed-invalid')
    }
    expect(issueCodes(input({ toolpath: toolpath(
      moves[0],
      { kind: 'linear', x: 1, y: 0, z: 9, feedRate: 100 },
    ) }))).toContain('linear-simultaneous-axes')
  })

  it('rejects collapsed motion and unrepresentable final depth', () => {
    expect(issueCodes(input({ toolpath: toolpath(
      moves[0],
      { kind: 'linear', x: -1.9999, y: -2, z: 10, feedRate: 1 },
      ...moves.slice(1),
    ) }))).toContain('quantized-move-collapsed')
    expect(issueCodes(input({ parameters: { ...parameters, depth: 1.0001 } }))).toContain('depth-unrepresentable')
  })

  it('rechecks first-rapid clearance after coordinate rounding without an initial point', () => {
    const result = issueCodes(input({
      parameters: { ...parameters, retractZ: 5.0004 },
      toolpath: toolpath(
        { kind: 'rapid', x: -2, y: -2, z: 5.0004 },
        ...moves.slice(1),
      ),
    }))
    expect(result).toContain('quantized-rapid-below-retract')
  })

  it('checks every known segment and includes the failing move index', () => {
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

  it('generates the toolpath without an initial position', () => {
    const generated = generateFacingToolpath(parameters)
    expect(generated.ok).toBe(true)
    if (!generated.ok) throw new Error('Expected generated path.')
    expect(issueCodes(input({ toolpath: generated.toolpath }))).toEqual([])
  })

  it('preserves inputs and returns deterministic diagnostics', () => {
    const value = input()
    const before = structuredClone(value)
    expect(validatePostprocessSafety(value)).toEqual(validatePostprocessSafety(value))
    expect(value).toEqual(before)
  })
})
