import { describe, expect, it } from 'vitest'
import { generateFacingToolpath } from '../../src/domain/facing/generateFacingToolpath'
import type { FacingParameters } from '../../src/domain/models/FacingParameters'
import type { ToolpathMove } from '../../src/domain/models/Toolpath'
import type { FacingGenerationOptions } from '../../src/domain/facing/facingLimits'

const validParameters: FacingParameters = {
  width: 20,
  height: 10,
  toolDiameter: 4,
  stepover: 4,
  depth: 2.5,
  stepdown: 1,
  safeZ: 10,
  retractZ: 5,
  feedXY: 300,
  feedZ: 100,
  spindleRPM: 8000,
}

const options: FacingGenerationOptions = {
  initialState: { x: 100, y: 100, z: 20, accessVerified: true },
  limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
}

const expectSuccess = (parameters = validParameters) => {
  const result = generateFacingToolpath(parameters, options)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error('Expected toolpath generation to succeed.')
  return result
}

describe('generateFacingToolpath', () => {
  it('generates the expanded envelope and expected deterministic path', () => {
    const { toolpath, geometry } = expectSuccess()
    expect(geometry.xMin).toBe(-2)
    expect(geometry.xMax).toBe(22)
    expect(geometry.scanlines).toEqual([-2, 2, 6, 10, 12])
    expect(geometry.depths).toEqual([-1, -2, -2.5])
    expect(toolpath.moves).toHaveLength(37)
  })

  it('alternates X direction and uses feedXY for cutting and feedZ for Z moves', () => {
    const { toolpath } = expectSuccess()
    const xMoves = toolpath.moves.filter(
      (move): move is Extract<ToolpathMove, { kind: 'linear' }> =>
        move.kind === 'linear' && move.feedRate === validParameters.feedXY,
    )
    expect(xMoves.filter(({ x }, index) => index === 0 || x !== xMoves[index - 1]?.x)
      .slice(0, 5)
      .map(({ x }) => x)).toEqual([22, -2, 22, -2, 22])
    expect(toolpath.moves.filter(
      (move): move is Extract<ToolpathMove, { kind: 'linear' }> =>
        move.kind === 'linear' && move.feedRate === validParameters.feedZ,
    ).map(({ z }) => z)).toEqual([-1, 5, -2, 5, -2.5, 5, 10])
  })

  it('requires an explicit initial state and verified access', () => {
    expect(generateFacingToolpath(validParameters)).toMatchObject({
      ok: false,
      errors: [{ code: 'invalid-initial-state' }],
    })
    expect(generateFacingToolpath(validParameters, {
      ...options,
      initialState: { ...options.initialState, accessVerified: false },
    })).toMatchObject({
      ok: false,
      errors: [{ code: 'initial-access-unverified' }],
    })
    expect(generateFacingToolpath(validParameters, {
      ...options,
      initialState: { ...options.initialState, z: 9 },
    })).toMatchObject({
      ok: false,
      errors: [{ code: 'invalid-initial-state' }],
    })
  })

  it('rejects invalid parameters and resource limits without mutation', () => {
    const parameters = { ...validParameters, width: 0 }
    const before = { ...parameters }
    expect(generateFacingToolpath(parameters, options)).toMatchObject({
      ok: false,
      errors: [{ code: 'invalid-parameters' }],
    })
    expect(parameters).toEqual(before)
    expect(generateFacingToolpath(validParameters, {
      ...options,
      limits: { maxScanlines: 2, maxDepthPasses: 100, maxMoves: 1000 },
    })).toMatchObject({
      ok: false,
      errors: [{ code: 'resource-limit-exceeded' }],
    })
  })

  it('is deterministic for identical inputs', () => {
    expect(generateFacingToolpath(validParameters, options)).toEqual(
      generateFacingToolpath(validParameters, options),
    )
  })
})
