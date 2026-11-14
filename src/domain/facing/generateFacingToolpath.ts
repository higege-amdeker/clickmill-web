import type { FacingParameters } from '../models/FacingParameters'
import type { Toolpath, ToolpathMove } from '../models/Toolpath'
import type { ValidationError } from '../models/ValidationResult'
import { validateFacing } from '../validation/validateFacing'
import {
  isValidFacingLimits,
  type FacingGenerationOptions,
  type FacingInitialState,
} from './facingLimits'
import {
  calculateFacingGeometry,
  estimateFacingGeometry,
  type FacingGeometry,
} from './facingGeometry'

export interface FacingGenerationError {
  readonly code:
    | 'invalid-parameters'
    | 'invalid-initial-state'
    | 'initial-access-unverified'
    | 'invalid-limits'
    | 'resource-limit-exceeded'
    | 'geometry-unrepresentable'
  readonly message: string
  readonly validationErrors?: readonly ValidationError[]
}

export type FacingToolpathResult =
  | {
      readonly ok: true
      readonly toolpath: Toolpath
      readonly geometry: FacingGeometry
    }
  | {
      readonly ok: false
      readonly errors: readonly FacingGenerationError[]
    }

const invalidInitialState = (state: FacingInitialState): boolean =>
  !Number.isFinite(state.x) ||
  !Number.isFinite(state.y) ||
  !Number.isFinite(state.z)

export function generateFacingToolpath(
  parameters: FacingParameters,
  options?: FacingGenerationOptions,
): FacingToolpathResult {
  const validation = validateFacing(parameters)
  if (!validation.valid) {
    return {
      ok: false,
      errors: [
        {
          code: 'invalid-parameters',
          message: 'Facing parameters are invalid.',
          validationErrors: validation.errors,
        },
      ],
    }
  }

  if (options === undefined) {
    return {
      ok: false,
      errors: [
        {
          code: 'invalid-initial-state',
          message: 'A known initial machine position is required; no implicit start is allowed.',
        },
      ],
    }
  }

  if (!isValidFacingLimits(options.limits)) {
    return {
      ok: false,
      errors: [
        {
          code: 'invalid-limits',
          message: 'Facing resource limits must be positive safe integers.',
        },
      ],
    }
  }

  if (invalidInitialState(options.initialState)) {
    return {
      ok: false,
      errors: [
        {
          code: 'invalid-initial-state',
          message: 'The initial machine position must contain finite coordinates.',
        },
      ],
    }
  }

  if (options.initialState.z < parameters.safeZ) {
    return {
      ok: false,
      errors: [
        {
          code: 'invalid-initial-state',
          message: 'The initial machine Z must be at or above safeZ.',
        },
      ],
    }
  }

  if (!options.initialState.accessVerified) {
    return {
      ok: false,
      errors: [
        {
          code: 'initial-access-unverified',
          message: 'Initial access and the travel corridor must be verified before motion generation.',
        },
      ],
    }
  }

  const estimate = estimateFacingGeometry(parameters)
  if (estimate === undefined) {
    return {
      ok: false,
      errors: [
        {
          code: 'geometry-unrepresentable',
          message: 'Facing geometry cannot be represented safely.',
        },
      ],
    }
  }

  if (
    estimate.scanlines > options.limits.maxScanlines ||
    estimate.depthPasses > options.limits.maxDepthPasses ||
    estimate.moves > options.limits.maxMoves
  ) {
    return {
      ok: false,
      errors: [
        {
          code: 'resource-limit-exceeded',
          message: 'Facing geometry exceeds one or more configured resource limits.',
        },
      ],
    }
  }

  const geometry = calculateFacingGeometry(parameters)
  if (geometry === undefined) {
    return {
      ok: false,
      errors: [
        {
          code: 'geometry-unrepresentable',
          message: 'Facing geometry cannot be represented safely.',
        },
      ],
    }
  }

  const moves: ToolpathMove[] = []
  const firstScanline = geometry.scanlines[0]
  if (firstScanline === undefined) {
    return {
      ok: false,
      errors: [
        {
          code: 'geometry-unrepresentable',
          message: 'Facing geometry has no scanlines.',
        },
      ],
    }
  }
  appendRapid(moves, geometry.xMin, firstScanline, parameters.safeZ)

  for (let depthIndex = 0; depthIndex < geometry.depths.length; depthIndex += 1) {
    const depth = geometry.depths[depthIndex]
    appendLinear(moves, geometry.xMin, firstScanline, depth, parameters.feedZ)

    for (let rowIndex = 0; rowIndex < geometry.scanlines.length; rowIndex += 1) {
      const x = rowIndex % 2 === 0 ? geometry.xMax : geometry.xMin
      appendLinear(moves, x, geometry.scanlines[rowIndex], depth, parameters.feedXY)

      const nextRow = geometry.scanlines[rowIndex + 1]
      if (nextRow !== undefined) {
        appendLinear(moves, x, nextRow, depth, parameters.feedXY)
      }
    }

    const lastMove = moves[moves.length - 1]
    appendLinear(moves, lastMove.x, lastMove.y, parameters.retractZ, parameters.feedZ)

    if (depthIndex < geometry.depths.length - 1) {
      appendRapid(moves, geometry.xMin, firstScanline, parameters.retractZ)
    }
  }

  const finalMove = moves[moves.length - 1]
  appendLinear(moves, finalMove.x, finalMove.y, parameters.safeZ, parameters.feedZ)

  return {
    ok: true,
    toolpath: { moves },
    geometry,
  }
}

function appendRapid(
  moves: ToolpathMove[],
  x: number,
  y: number,
  z: number,
): void {
  moves.push({ kind: 'rapid', x, y, z })
}

function appendLinear(
  moves: ToolpathMove[],
  x: number,
  y: number,
  z: number,
  feedRate: number,
): void {
  moves.push({ kind: 'linear', x, y, z, feedRate })
}

