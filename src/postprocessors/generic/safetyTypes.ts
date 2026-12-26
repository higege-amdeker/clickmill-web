import type { FacingParameters } from '../../domain/models/FacingParameters'
import type { Toolpath } from '../../domain/models/Toolpath'
import type { PostprocessorIssue } from './types'

export interface PostprocessSafetyInput {
  readonly toolpath: Toolpath
  readonly parameters: FacingParameters
}

export type PostprocessSafetyResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly issues: readonly PostprocessorIssue[] }
