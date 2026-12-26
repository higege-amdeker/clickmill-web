export interface FacingInitialState {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly accessVerified: boolean
}

export interface FacingGenerationOptions {
  readonly initialState: FacingInitialState
}

