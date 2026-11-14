import { describe, expect, expectTypeOf, it } from 'vitest'
import type { Toolpath } from '../../../src/domain/models/Toolpath'
import {
  DEFAULT_GENERIC_GCODE_OPTIONS,
  type GenericPostprocessorInput,
  type PostprocessorResult,
} from '../../../src/postprocessors/generic/types'

describe('generic postprocessor types', () => {
  it('reuses the existing toolpath and keeps spindle output off by default', () => {
    expectTypeOf<GenericPostprocessorInput['toolpath']>().toEqualTypeOf<Toolpath>()
    expect(DEFAULT_GENERIC_GCODE_OPTIONS.outputSpindleCommands).toBe(false)
  })

  it('distinguishes success from failure without returning NC text on failure', () => {
    expectTypeOf<Extract<PostprocessorResult, { ok: true }>['ncText']>().toEqualTypeOf<string>()
    expectTypeOf<Extract<PostprocessorResult, { ok: true }>['fileName']>().toEqualTypeOf<string>()
    expectTypeOf<Extract<PostprocessorResult, { ok: false }>['ncText']>().toEqualTypeOf<undefined>()
    expectTypeOf<Extract<PostprocessorResult, { ok: false }>['fileName']>().toEqualTypeOf<undefined>()
  })
})
