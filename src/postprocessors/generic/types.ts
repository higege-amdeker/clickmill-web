import type { Toolpath, ToolpathCoordinate } from '../../domain/models/Toolpath'

/**
 * Formatting and optional spindle settings for a generic postprocessor.
 * Controller support and spindle approval must be checked before use.
 */
export interface GenericGCodeOptions {
  readonly coordinateDecimals: 3
  readonly fileExtension: '.nc'
  readonly outputSpindleCommands: boolean
  readonly spindleRpm?: number
  readonly clockwiseSpindleConfirmed?: boolean
  readonly controllerSpindleCommandsVerified?: boolean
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

