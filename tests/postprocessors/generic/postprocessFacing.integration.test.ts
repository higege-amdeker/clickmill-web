import { describe, expect, it } from 'vitest'
import { generateFacingToolpath } from '../../../src/domain/facing/generateFacingToolpath'
import type { FacingParameters } from '../../../src/domain/models/FacingParameters'
import type { Toolpath, ToolpathMove } from '../../../src/domain/models/Toolpath'
import { validateGenerationReadiness } from '../../../src/domain/validation/validateGenerationReadiness'
import { postprocessFacing } from '../../../src/postprocessors/generic/postprocessFacing'
import type { GenericFacingPostprocessorInput, PostprocessorResult } from '../../../src/postprocessors/generic/types'

const parameters: FacingParameters = {
  width: 20, height: 10, toolDiameter: 4, stepover: 2, depth: 2.5,
  stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
}

function fixture(): GenericFacingPostprocessorInput {
  // This independent start is part of the test setup, not derived from the first move.
  const initialPosition = { x: 0, y: 0, z: 10 }
  const generated = generateFacingToolpath(parameters, {
    initialState: { ...initialPosition, accessVerified: true },
    limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
  })
  if (!generated.ok) throw new Error('Facing fixture generation failed.')
  return {
    parameters: { ...parameters },
    toolpath: generated.toolpath,
    safety: {
      initialPosition: { coordinateSystem: 'work', position: initialPosition, confirmed: true },
      workEnvelope: { min: { x: -10, y: -10, z: -5 }, max: { x: 30, y: 20, z: 20 } },
      rapidEnvelope: { min: { x: -10, y: -10, z: 5 }, max: { x: 30, y: 20, z: 20 } },
      machineLimits: { min: { x: 0, y: 0, z: 0 }, max: { x: 200, y: 200, z: 200 } },
      workToMachine: { kind: 'translation', offset: { x: 100, y: 100, z: 100 }, confirmed: true },
      confirmations: {
        workEnvelope: true, externalTravel: true, fixtureClearance: true,
        rapidClearance: true, retractArea: true, workOffset: true, toolLength: true, machineLimits: true,
      },
    },
    options: {
      coordinateDecimals: 3, fileExtension: '.nc', outputSpindleCommands: false,
      spindleRpm: 8000, clockwiseSpindleConfirmed: true, controllerSpindleCommandsVerified: true,
    },
    fileName: 'facing',
    controllerSupport: { G21: true, G90: true, G17: true, G0: true, G1: true, M2: true, S: true, M3: true, M5: true },
    spindleOperation: { readinessProcedureConfirmed: true, externalManagementConfirmed: true },
  }
}

interface ParsedMotion {
  readonly kind: 'G0' | 'G1'
  readonly x: string
  readonly y: string
  readonly z: string
  readonly feed?: string
}

function parseNc(text: string): { readonly lines: readonly string[]; readonly motions: readonly ParsedMotion[] } {
  expect(text).toMatch(/^[A-Z0-9. \n-]+$/)
  expect(text).not.toContain('\r')
  expect(text).not.toMatch(/NaN|Infinity|-0\.000(?:\s|$)/)
  expect(text.endsWith('\n')).toBe(true)
  const lines = text.slice(0, -1).split('\n')
  expect(lines.every((line) => line.length > 0 && line === line.trim() && !line.includes('  '))).toBe(true)
  expect(lines[0]).toBe('G21 G90 G17')
  expect(lines.at(-1)).toBe('M2')

  const motions: ParsedMotion[] = []
  for (const line of lines.slice(1, -1)) {
    if (/^S[1-9]\d* M3$/.test(line) || line === 'M5') continue
    const match = /^(G[01]) X(-?(?:0|[1-9]\d*)\.\d{3}) Y(-?(?:0|[1-9]\d*)\.\d{3}) Z(-?(?:0|[1-9]\d*)\.\d{3})(?: F((?:0|[1-9]\d*)\.\d{3}))?$/.exec(line)
    if (!match || (match[1] !== 'G0' && match[1] !== 'G1')) {
      throw new Error(`Unexpected NC line: ${line}`)
    }
    expect(match[1] === 'G1').toBe(match[5] !== undefined)
    motions.push({ kind: match[1], x: match[2], y: match[3], z: match[4], feed: match[5] })
  }
  return { lines, motions }
}

function expectedFixed(value: number): string {
  const fixed = value.toFixed(3)
  return fixed === '-0.000' ? '0.000' : fixed
}

function expectMatchingMoves(motions: readonly ParsedMotion[], toolpath: Toolpath): void {
  expect(motions).toHaveLength(toolpath.moves.length)
  for (const [index, move] of toolpath.moves.entries()) {
    expect(motions[index]).toEqual({
      kind: move.kind === 'rapid' ? 'G0' : 'G1',
      x: expectedFixed(move.x),
      y: expectedFixed(move.y),
      z: expectedFixed(move.z),
      feed: move.kind === 'linear' ? expectedFixed(move.feedRate) : undefined,
    })
  }
}

function expectFailure(value: GenericFacingPostprocessorInput, code?: string): void {
  const before = structuredClone(value)
  const result = postprocessFacing(value)
  expect(result.ok).toBe(false)
  expect(result).not.toHaveProperty('ncText')
  expect(result).not.toHaveProperty('fileName')
  if (result.ok) throw new Error('Expected postprocessing failure.')
  expect(result.issues.length).toBeGreaterThan(0)
  if (code) expect(result.issues.map((item) => item.code)).toContain(code)
  expect(value).toEqual(before)
}

function replaceMove(path: Toolpath, index: number, move: ToolpathMove): Toolpath {
  return { moves: path.moves.map((original, i) => i === index ? move : original) }
}

function expectSuccess(result: PostprocessorResult): string {
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(`Postprocessing failed: ${JSON.stringify(result.issues)}`)
  expect(result.fileName).toBe('facing.nc')
  expect(result.ncText.length).toBeGreaterThan(0)
  return result.ncText
}

describe('facing generator to generic postprocessor integration', () => {
  it('NC-005/006/007: emits the complete ordered 8-row, 3-depth path', () => {
    const value = fixture()
    const before = structuredClone(value)
    const text = expectSuccess(postprocessFacing(value))
    const { motions } = parseNc(text)
    expectMatchingMoves(motions, value.toolpath)
    expect(value.toolpath.moves).toHaveLength(55)

    const rows = [-2, 0, 2, 4, 6, 8, 10, 12]
    const depths = [-1, -2, -2.5]
    const cuts = value.toolpath.moves.filter((move, index, moves) =>
      move.kind === 'linear' && move.feedRate === 300 && index > 0 &&
      moves[index - 1].x !== move.x && moves[index - 1].y === move.y,
    )
    expect(cuts).toHaveLength(24)
    expect(cuts.map(({ x, y, z }) => [x, y, z])).toEqual(
      depths.flatMap((z) => rows.map((y, index) => [index % 2 === 0 ? 22 : -2, y, z])),
    )
    expect(value).toEqual(before)
  })

  it('NC-015/017/019: toggles only spindle lines and remains deterministic', () => {
    const off = fixture()
    const on = { ...off, options: { ...off.options, outputSpindleCommands: true } }
    const offText = expectSuccess(postprocessFacing(off))
    const onText = expectSuccess(postprocessFacing(on))
    expect(postprocessFacing(off)).toEqual(postprocessFacing(off))
    const offNc = parseNc(offText)
    const onNc = parseNc(onText)
    expect(onNc.lines[1]).toBe('S8000 M3')
    expect(onNc.lines.at(-2)).toBe('M5')
    expect(onNc.lines.filter((line) => line !== 'S8000 M3' && line !== 'M5')).toEqual(offNc.lines)
    expect(onNc.motions).toEqual(offNc.motions)
    expectMatchingMoves(onNc.motions, off.toolpath)
    expect(offNc.lines.some((line) => /^(?:S|M3|M5)/.test(line))).toBe(false)
    expectFailure({ ...off, spindleOperation: { readinessProcedureConfirmed: true, externalManagementConfirmed: false } }, 'external-spindle-unconfirmed')
  })

  it('NC-009: rejects unknown initial position', () => {
    const value = fixture()
    expectFailure({ ...value, safety: { ...value.safety, initialPosition: undefined } }, 'initial-position-unverified')
  })

  it('NC-010: rejects XY rapid below retractZ', () => {
    const value = fixture()
    expectFailure({
      ...value,
      safety: { ...value.safety, initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 4 }, confirmed: true } },
      toolpath: replaceMove(value.toolpath, 0, { kind: 'rapid', x: -2, y: -2, z: 4 }),
    }, 'rapid-below-retract')
  })

  it('NC-011: rejects simultaneous XY and Z rapid in the initial segment', () => {
    const value = fixture()
    expectFailure({
      ...value,
      safety: { ...value.safety, initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 11 }, confirmed: true } },
    }, 'rapid-simultaneous-axes')
  })

  it('NC-012/013: rejects missing fixture, overtravel, offset and tool-length confirmations', () => {
    const value = fixture()
    const confirmations = value.safety?.confirmations
    if (!confirmations) throw new Error('Fixture confirmations are missing.')
    for (const field of ['fixtureClearance', 'externalTravel', 'workEnvelope', 'rapidClearance', 'workOffset', 'toolLength'] as const) {
      expectFailure({ ...value, safety: { ...value.safety, confirmations: { ...confirmations, [field]: false } } }, 'confirmation-missing')
    }
  })

  it('NC-014: rejects a position that leaves the envelope only after rounding', () => {
    const value = fixture()
    const moves = value.toolpath.moves.map((move) =>
      move.x === 22 ? { ...move, x: 21.9996 } : move,
    )
    expectFailure({
      ...value, toolpath: { moves },
      safety: { ...value.safety, workEnvelope: { min: { x: -10, y: -10, z: -5 }, max: { x: 21.9996, y: 20, z: 20 } } },
    }, 'quantized-work-envelope-exceeded')
  })

  it('NC-016: rejects spindle ON when controller spindle support is absent', () => {
    const value = fixture()
    expectFailure({
      ...value,
      options: { ...value.options, outputSpindleCommands: true },
      controllerSupport: { ...value.controllerSupport, M3: false },
    }, 'controller-command-unconfirmed')
  })

  it('NC-018/020: rejects an insufficient final retract and never returns NC', () => {
    const value = fixture()
    const index = value.toolpath.moves.length - 1
    const last = value.toolpath.moves[index]
    expectFailure({ ...value, toolpath: replaceMove(value.toolpath, index, { ...last, z: 5 }) }, 'final-height-insufficient')
  })

  it('rejects invalid coordinates, feed, filename, spindle and controller', () => {
    const value = fixture()
    for (const coordinate of [NaN, Infinity, -Infinity]) {
      expectFailure({ ...value, toolpath: replaceMove(value.toolpath, 0, { kind: 'rapid', x: coordinate, y: -2, z: 10 }) }, 'coordinate-invalid')
    }
    for (const feedRate of [0, -1]) {
      expectFailure({ ...value, toolpath: replaceMove(value.toolpath, 1, { kind: 'linear', x: -2, y: -2, z: -1, feedRate }) }, 'feed-invalid')
    }
    expectFailure({ ...value, toolpath: { moves: [] } }, 'toolpath-empty')
    expectFailure({ ...value, fileName: '../part' }, 'filename-invalid')
    expectFailure({ ...value, options: { ...value.options, outputSpindleCommands: true, spindleRpm: 1.5 } }, 'spindle-speed-invalid')
    expectFailure({ ...value, controllerSupport: { ...value.controllerSupport, G90: false } }, 'controller-command-unconfirmed')
  })

  it('rejects a cutting move that disappears when rounded', () => {
    const value = fixture()
    const first = value.toolpath.moves[2]
    const moves = [...value.toolpath.moves]
    moves.splice(2, 0, { kind: 'linear', x: -1.9999, y: -2, z: -1, feedRate: 300 })
    moves[3] = first
    expectFailure({ ...value, toolpath: { moves } }, 'quantized-move-collapsed')
  })

  it('rejects a Y cutting transition exceeding stepover only after quantization', () => {
    const value = fixture()
    const changed = { ...value.parameters, stepover: 2.0004 }
    const generated = generateFacingToolpath(changed, {
      initialState: { x: 0, y: 0, z: 10, accessVerified: true },
      limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
    })
    if (!generated.ok) throw new Error('Facing fixture generation failed.')
    expectFailure({ ...value, parameters: changed, toolpath: generated.toolpath }, 'quantized-stepover-exceeded')
  })

  it('accepts quantized decimal transitions exactly equal to stepover', () => {
    const value = fixture()
    const changed = { ...value.parameters, stepover: 0.3 }
    const generated = generateFacingToolpath(changed, {
      initialState: { x: 0, y: 0, z: 10, accessVerified: true },
      limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
    })
    if (!generated.ok) throw new Error('Facing fixture generation failed.')
    expect(postprocessFacing({ ...value, parameters: changed, toolpath: generated.toolpath }).ok).toBe(true)
  })

  it('documents that increased work height does not invalidate an old incomplete path', () => {
    const value = fixture()
    const changed = { ...value, parameters: { ...value.parameters, height: 12 } }
    expect(postprocessFacing(changed).ok).toBe(true)
    expect(Math.max(...value.toolpath.moves.map((move) => move.y))).toBe(12)
    expect(changed.parameters.height + changed.parameters.toolDiameter / 2).toBe(14)
    expect(validateGenerationReadiness(changed.parameters, { safetyCheckCompleted: true }).ready).toBe(false)
  })
})
