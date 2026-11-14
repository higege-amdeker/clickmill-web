export interface FacingLimits {
  readonly maxScanlines: number
  readonly maxDepthPasses: number
  readonly maxMoves: number
}

export interface FacingInitialState {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly accessVerified: boolean
}

export interface FacingGenerationOptions {
  readonly initialState: FacingInitialState
  readonly limits: FacingLimits
}

export interface FacingResourceEstimate {
  readonly scanlines: number
  readonly depthPasses: number
  readonly moves: number
}

export const isValidFacingLimits = (limits: FacingLimits): boolean =>
  Number.isSafeInteger(limits.maxScanlines) &&
  limits.maxScanlines > 0 &&
  Number.isSafeInteger(limits.maxDepthPasses) &&
  limits.maxDepthPasses > 0 &&
  Number.isSafeInteger(limits.maxMoves) &&
  limits.maxMoves > 0

