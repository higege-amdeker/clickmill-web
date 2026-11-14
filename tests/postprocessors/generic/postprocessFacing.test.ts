import { describe, expect, it } from 'vitest'
import { generateFacingToolpath } from '../../../src/domain/facing/generateFacingToolpath'
import type { GenericFacingPostprocessorInput } from '../../../src/postprocessors/generic/types'
import { postprocessFacing } from '../../../src/postprocessors/generic/postprocessFacing'

const input: GenericFacingPostprocessorInput = {
  parameters: {
    width: 20, height: 10, toolDiameter: 4, stepover: 4, depth: 1,
    stepdown: 1, safeZ: 10, retractZ: 5, feedXY: 300, feedZ: 100, spindleRPM: 8000,
  },
  toolpath: {
    moves: [
      { kind: 'rapid', x: -2, y: -2, z: 10 },
      { kind: 'linear', x: -2, y: -2, z: -1, feedRate: 100 },
      { kind: 'linear', x: 22, y: -2, z: -1, feedRate: 300 },
      { kind: 'linear', x: 22, y: -2, z: 10, feedRate: 100 },
    ],
  },
  safety: {
    initialPosition: { coordinateSystem: 'work', position: { x: 0, y: 0, z: 10 }, confirmed: true },
    workEnvelope: { min: { x: -10, y: -10, z: -5 }, max: { x: 30, y: 20, z: 20 } },
    rapidEnvelope: { min: { x: -10, y: -10, z: 5 }, max: { x: 30, y: 20, z: 20 } },
    machineLimits: { min: { x: 0, y: 0, z: 0 }, max: { x: 200, y: 200, z: 200 } },
    workToMachine: { kind: 'translation', offset: { x: 100, y: 100, z: 100 }, confirmed: true },
    confirmations: {
      workEnvelope: true, externalTravel: true, fixtureClearance: true,
      rapidClearance: true, retractArea: true, workOffset: true, toolLength: true, machineLimits: true,
    },
  },
  options: { coordinateDecimals: 3, fileExtension: '.nc', outputSpindleCommands: false },
  fileName: 'part',
  controllerSupport: { G21: true, G90: true, G17: true, G0: true, G1: true, M2: true },
  spindleOperation: { readinessProcedureConfirmed: true, externalManagementConfirmed: true },
}

describe('postprocessFacing', () => {
  it('outputs the exact deterministic generic program without spindle commands', () => {
    const result = postprocessFacing(input)
    expect(result).toEqual({
      ok: true,
      fileName: 'part.nc',
      ncText: [
        'G21 G90 G17',
        'G0 X-2.000 Y-2.000 Z10.000',
        'G1 X-2.000 Y-2.000 Z-1.000 F100.000',
        'G1 X22.000 Y-2.000 Z-1.000 F300.000',
        'G1 X22.000 Y-2.000 Z10.000 F100.000',
        'M2',
        '',
      ].join('\n'),
    })
    expect(result).toEqual(postprocessFacing(input))
    if (!result.ok) throw new Error('Expected successful postprocessing.')
    expect(result.ncText).not.toContain('\r')
    expect(result.ncText).not.toMatch(/(?:^|\s)(?:S\d+|M3|M5)(?:\s|$)/)
  })

  it('places spindle start before motions and stop after retraction', () => {
    const result = postprocessFacing({
      ...input,
      options: { ...input.options, outputSpindleCommands: true, spindleRpm: 12000, clockwiseSpindleConfirmed: true, controllerSpindleCommandsVerified: true },
      controllerSupport: { ...input.controllerSupport, S: true, M3: true, M5: true },
    })
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected successful postprocessing.')
    const lines = result.ncText.trimEnd().split('\n')
    expect(lines[1]).toBe('S12000 M3')
    expect(lines.at(-2)).toBe('M5')
    expect(lines.at(-1)).toBe('M2')
    expect(lines.at(-3)).toBe('G1 X22.000 Y-2.000 Z10.000 F100.000')
  })

  it('requires all controller commands and spindle operation confirmations', () => {
    for (const command of ['G21', 'G90', 'G17', 'G0', 'G1', 'M2'] as const) {
      const result = postprocessFacing({ ...input, controllerSupport: { ...input.controllerSupport, [command]: false } })
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.issues).toContainEqual(expect.objectContaining({ code: 'controller-command-unconfirmed', field: command }))
    }
    expect(postprocessFacing({ ...input, spindleOperation: { readinessProcedureConfirmed: false, externalManagementConfirmed: true } }).ok).toBe(false)
    expect(postprocessFacing({ ...input, spindleOperation: { readinessProcedureConfirmed: true, externalManagementConfirmed: false } }).ok).toBe(false)
  })

  it('rejects spindle-on without each required condition', () => {
    const on = { ...input.options, outputSpindleCommands: true, spindleRpm: 12000, clockwiseSpindleConfirmed: true, controllerSpindleCommandsVerified: true }
    const support = { ...input.controllerSupport, S: true, M3: true, M5: true }
    for (const options of [
      { ...on, spindleRpm: undefined },
      { ...on, spindleRpm: 1.5 },
      { ...on, clockwiseSpindleConfirmed: false },
      { ...on, controllerSpindleCommandsVerified: false },
    ]) {
      expect(postprocessFacing({ ...input, options, controllerSupport: support }).ok).toBe(false)
    }
    for (const command of ['S', 'M3', 'M5'] as const) {
      expect(postprocessFacing({ ...input, options: on, controllerSupport: { ...support, [command]: false } }).ok).toBe(false)
    }
  })

  it('rejects invalid filenames, options and missing safety without returning NC text', () => {
    const invalidDecimals = { ...input.options }
    const invalidExtension = { ...input.options }
    Reflect.set(invalidDecimals, 'coordinateDecimals', 2)
    Reflect.set(invalidExtension, 'fileExtension', '.txt')
    const invalid: GenericFacingPostprocessorInput[] = [
      { ...input, fileName: '../part' },
      { ...input, fileName: '' },
      { ...input, options: invalidDecimals },
      { ...input, options: invalidExtension },
      { ...input, options: { ...input.options, spindleRpm: NaN } },
      { ...input, safety: undefined },
      { ...input, toolpath: { moves: [] } },
      { ...input, toolpath: { moves: new Array(4) } },
    ]
    for (const value of invalid) {
      const result = postprocessFacing(value)
      expect(result.ok).toBe(false)
      expect(result).not.toHaveProperty('ncText')
      expect(result).not.toHaveProperty('fileName')
    }
  })

  it('propagates safety issues, including quantization failures', () => {
    const unknownStart = postprocessFacing({ ...input, safety: { ...input.safety, initialPosition: undefined } })
    expect(unknownStart).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'initial-position-unverified' })]) })
    const rounded = postprocessFacing({ ...input, parameters: { ...input.parameters, depth: 1.0001 } })
    expect(rounded).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'depth-unrepresentable' })]) })
    expect(rounded).not.toHaveProperty('ncText')
  })

  it('does not serialize a path that only violates an envelope after rounding', () => {
    const result = postprocessFacing({
      ...input,
      safety: {
        ...input.safety,
        workEnvelope: { min: { x: -10, y: -10, z: -5 }, max: { x: 21.9996, y: 20, z: 20 } },
      },
      toolpath: { moves: [
        { kind: 'rapid', x: -2, y: -2, z: 10 },
        { kind: 'linear', x: -2, y: -2, z: -1, feedRate: 100 },
        { kind: 'linear', x: 21.9996, y: -2, z: -1, feedRate: 300 },
        { kind: 'linear', x: 21.9996, y: -2, z: 10, feedRate: 100 },
      ] },
    })
    expect(result).toMatchObject({
      ok: false,
      issues: expect.arrayContaining([expect.objectContaining({ code: 'quantized-work-envelope-exceeded' })]),
    })
    expect(result).not.toHaveProperty('ncText')
  })

  it('integrates the facing generator without changing its path', () => {
    const generated = generateFacingToolpath(input.parameters, {
      initialState: { x: 0, y: 0, z: 10, accessVerified: true },
      limits: { maxScanlines: 100, maxDepthPasses: 100, maxMoves: 1000 },
    })
    expect(generated.ok).toBe(true)
    if (!generated.ok) throw new Error('Expected generated path.')
    const before = structuredClone(generated.toolpath)
    expect(postprocessFacing({ ...input, toolpath: generated.toolpath }).ok).toBe(true)
    expect(generated.toolpath).toEqual(before)
  })

  it('formats negative zero and preserves the input', () => {
    const value: GenericFacingPostprocessorInput = {
      ...input,
      toolpath: { moves: [
        { kind: 'rapid', x: -0, y: -0, z: 10 },
        { kind: 'linear', x: -0, y: -0, z: -1, feedRate: 100 },
        { kind: 'linear', x: 22, y: -0, z: -1, feedRate: 300 },
        { kind: 'linear', x: 22, y: -0, z: 10, feedRate: 100 },
      ] },
    }
    const before = structuredClone(value)
    const result = postprocessFacing(value)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected successful postprocessing.')
    expect(result.ncText).not.toContain('-0.000')
    expect(result.ncText).toContain('G0 X0.000 Y0.000 Z10.000')
    expect(value).toEqual(before)
  })
})
