import type { FacingParameters } from '../models/FacingParameters'
const FLOATING_POINT_TOLERANCE = 16 * Number.EPSILON
const maxArrayLength = 0xffff_ffff

interface FacingGeometryEstimate {
  readonly scanlines: number
  readonly depthPasses: number
  readonly moves: number
}

export interface FacingGeometry {
  readonly xMin: number
  readonly xMax: number
  readonly scanlines: readonly number[]
  readonly depths: readonly number[]
}

const countIntervals = (range: number, step: number): number => {
  const ratio = range / step
  const tolerance = FLOATING_POINT_TOLERANCE * Math.max(1, Math.abs(ratio))
  return Math.max(1, Math.ceil(ratio - tolerance))
}

const isSafeCount = (value: number): boolean =>
  Number.isSafeInteger(value) && value > 0 && value <= maxArrayLength

export function calculateFacingGeometry(
  parameters: FacingParameters,
): FacingGeometry | undefined {
  const estimate = estimateFacingGeometry(parameters)
  if (estimate === undefined) {
    return undefined
  }

  const radius = parameters.toolDiameter / 2
  const xMin = -radius
  const xMax = parameters.width + radius
  const yMin = -radius
  const yMax = parameters.height + radius
  const scanlineIntervals = estimate.scanlines - 1
  const depthPasses = estimate.depthPasses

  if (!isSafeCount(scanlineIntervals) || !isSafeCount(depthPasses)) {
    return undefined
  }

  const scanlines = Array.from({ length: scanlineIntervals + 1 }, (_, index) =>
    index === scanlineIntervals ? yMax : yMin + index * parameters.stepover,
  )
  const depths = Array.from({ length: depthPasses }, (_, index) => {
    const pass = index + 1
    return pass === depthPasses
      ? -parameters.depth
      : -Math.min(pass * parameters.stepdown, parameters.depth)
  })
  if (
    scanlines.some((value, index) => index > 0 && value <= scanlines[index - 1]) ||
    depths.some((value, index) => index > 0 && value === depths[index - 1])
  ) {
    return undefined
  }

  return {
    xMin,
    xMax,
    scanlines,
    depths,
  }
}

function estimateFacingGeometry(
  parameters: FacingParameters,
): FacingGeometryEstimate | undefined {
  const radius = parameters.toolDiameter / 2
  const scanlineIntervals = countIntervals(
    parameters.height + radius - (-radius),
    parameters.stepover,
  )
  const depthPasses = countIntervals(parameters.depth, parameters.stepdown)

  if (!isSafeCount(scanlineIntervals) || !isSafeCount(depthPasses)) {
    return undefined
  }

  const scanlines = scanlineIntervals + 1
  const moves = depthPasses * (2 * scanlines + 2) + 1
  if (!isSafeCount(scanlines) || !isSafeCount(moves)) {
    return undefined
  }

  return {
    scanlines,
    depthPasses,
    moves,
  }
}

