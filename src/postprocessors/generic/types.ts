import type { Toolpath, ToolpathCoordinate } from '../../domain/models/Toolpath'
import type { PostprocessSafetyInput } from './safetyTypes'

/** Formatting and optional spindle output settings for a generic postprocessor. */
export interface GenericGCodeOptions {
  readonly coordinateDecimals: 3
  readonly fileExtension: '.nc'
  readonly outputSpindleCommands: boolean
  readonly spindleRpm?: number
}

export const DEFAULT_GENERIC_GCODE_OPTIONS: GenericGCodeOptions = {
  coordinateDecimals: 3,
  fileExtension: '.nc',
  outputSpindleCommands: false,
}

export interface GenericPostprocessorInput {
  readonly toolpath: Toolpath
  readonly options: GenericGCodeOptions
}

export interface GenericFacingPostprocessorInput extends GenericPostprocessorInput, PostprocessSafetyInput {
  readonly fileName: string
}

export interface PostprocessorIssue {
  readonly code: string
  readonly message: string
  readonly field?: string
  readonly moveIndex?: number
  readonly position?: ToolpathCoordinate
}

export type PostprocessorResult =
  | {
      readonly ok: true
      readonly ncText: string
      readonly fileName: string
      readonly issues?: never
    }
  | {
      readonly ok: false
      readonly issues: readonly PostprocessorIssue[]
      readonly ncText?: never
      readonly fileName?: never
    }

