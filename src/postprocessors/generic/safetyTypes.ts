import type { FacingParameters } from '../../domain/models/FacingParameters'
import type { Toolpath, ToolpathCoordinate } from '../../domain/models/Toolpath'
import type { PostprocessorIssue } from './types'

/** The operator-confirmed starting position in work coordinates. */
export interface PostprocessSafetyContext {
  readonly initialPosition?: {
    readonly coordinateSystem: 'work'
    readonly position: ToolpathCoordinate
    readonly confirmed: boolean
  }
}

export interface PostprocessSafetyInput {
  readonly toolpath: Toolpath
  readonly parameters: FacingParameters
  readonly safety?: PostprocessSafetyContext
}

export type PostprocessSafetyResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly issues: readonly PostprocessorIssue[] }
