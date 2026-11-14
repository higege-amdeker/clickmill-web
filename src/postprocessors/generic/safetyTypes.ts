import type { FacingParameters } from '../../domain/models/FacingParameters'
import type { Toolpath, ToolpathCoordinate } from '../../domain/models/Toolpath'
import type { PostprocessorIssue } from './types'

/** Inclusive, axis-aligned bounds; coordinates are in the frame documented at each use. */
export interface SafetyBounds {
  readonly min: ToolpathCoordinate
  readonly max: ToolpathCoordinate
}

export interface PostprocessSafetyContext {
  readonly initialPosition?: {
    readonly coordinateSystem: 'work'
    readonly position: ToolpathCoordinate
    readonly confirmed: boolean
  }
  /** Tool-center bounds in work coordinates. */
  readonly workEnvelope?: SafetyBounds
  /** Verified rapid/retraction envelope in work coordinates. */
  readonly rapidEnvelope?: SafetyBounds
  /** Machine-coordinate limits for the effective tool reference point. */
  readonly machineLimits?: SafetyBounds
  /** Effective machine = work + offset, including active tool-length compensation. */
  readonly workToMachine?: {
    readonly kind: 'translation'
    readonly offset: ToolpathCoordinate
    readonly confirmed: boolean
  }
  /** Operator declarations, not measurements or collision guarantees. */
  readonly confirmations?: {
    readonly workEnvelope: boolean
    readonly externalTravel: boolean
    readonly fixtureClearance: boolean
    readonly rapidClearance: boolean
    readonly retractArea: boolean
    readonly workOffset: boolean
    readonly toolLength: boolean
    readonly machineLimits: boolean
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
