import type { ToolpathCoordinate, ToolpathMove } from '../../domain/models/Toolpath'
import { validateFacing } from '../../domain/validation/validateFacing'
import { formatCoordinate, formatFeed } from './formatNumber'
import { quantizedStepoverExceeded, validateFacingLinearSegment } from './facingSafety'
import type { PostprocessorIssue } from './types'
import type {
  PostprocessSafetyContext,
  PostprocessSafetyInput,
  PostprocessSafetyResult,
  SafetyBounds,
} from './safetyTypes'

type Axis = 'x' | 'y' | 'z'
const axes: readonly Axis[] = ['x', 'y', 'z']

type ConfirmedContext = Required<PostprocessSafetyContext>

const isFinitePosition = (position: ToolpathCoordinate | undefined): position is ToolpathCoordinate =>
  position !== undefined && position !== null && axes.every((axis) => Number.isFinite(position[axis]))

const validBounds = (bounds: SafetyBounds | undefined): bounds is SafetyBounds =>
  bounds !== undefined &&
  bounds !== null &&
  isFinitePosition(bounds.min) &&
  isFinitePosition(bounds.max) &&
  axes.every((axis) => bounds.min[axis] <= bounds.max[axis])

function issue(
  issues: PostprocessorIssue[],
  code: string,
  message: string,
  moveIndex?: number,
  position?: ToolpathCoordinate,
): void {
  issues.push({ code, message, ...(moveIndex === undefined ? {} : { moveIndex }), ...(position === undefined ? {} : { position: { ...position } }) })
}

function validateContext(
  safety: PostprocessSafetyContext | undefined,
  issues: PostprocessorIssue[],
): safety is ConfirmedContext {
  const initial = safety?.initialPosition
  if (!initial || initial.coordinateSystem !== 'work' || initial.confirmed !== true) {
    issue(issues, 'initial-position-unverified', 'A confirmed initial XYZ in work coordinates is required.')
  } else if (!isFinitePosition(initial.position)) {
    issue(issues, 'initial-position-invalid', 'Initial coordinates must be finite.')
  }

  for (const [field, bounds] of [
    ['workEnvelope', safety?.workEnvelope],
    ['rapidEnvelope', safety?.rapidEnvelope],
    ['machineLimits', safety?.machineLimits],
  ] as const) {
    if (!validBounds(bounds)) {
      issues.push({ code: 'bounds-invalid', field, message: `${field} must have finite, ordered XYZ bounds.` })
    }
  }

  const transform = safety?.workToMachine
  if (!transform || transform.kind !== 'translation' || transform.confirmed !== true || !isFinitePosition(transform.offset)) {
    issue(issues, 'machine-transform-unverified', 'A confirmed work-to-machine translation including tool compensation is required.')
  }

  for (const field of [
    'workEnvelope', 'externalTravel', 'fixtureClearance', 'rapidClearance',
    'retractArea', 'workOffset', 'toolLength', 'machineLimits',
  ] as const) {
    if (safety?.confirmations?.[field] !== true) {
      issues.push({ code: 'confirmation-missing', field, message: `${field} confirmation is required.` })
    }
  }
  return issues.length === 0
}

const withinBounds = (point: ToolpathCoordinate, bounds: SafetyBounds): boolean =>
  axes.every((axis) => point[axis] >= bounds.min[axis] && point[axis] <= bounds.max[axis])

// TwoSum preserves the rounding remainder so equality at a machine limit is
// not silently accepted when the exact sum lies just beyond that limit.
function sumWithinBounds(value: number, offset: number, min: number, max: number): boolean {
  const sum = value + offset
  if (!Number.isFinite(sum)) return false
  const offsetPart = sum - value
  const remainder = (value - (sum - offsetPart)) + (offset - offsetPart)
  return (sum > min || (sum === min && remainder >= 0)) &&
    (sum < max || (sum === max && remainder <= 0))
}

function validatePosition(
  position: ToolpathCoordinate,
  safety: ConfirmedContext,
  issues: PostprocessorIssue[],
  moveIndex: number | undefined,
  quantized: boolean,
): void {
  const prefix = quantized ? 'quantized-' : ''
  if (!withinBounds(position, safety.workEnvelope)) {
    issue(issues, `${prefix}work-envelope-exceeded`, 'Position is outside the confirmed work-coordinate envelope.', moveIndex, position)
  }
  if (!axes.every((axis) => sumWithinBounds(
    position[axis], safety.workToMachine.offset[axis],
    safety.machineLimits.min[axis], safety.machineLimits.max[axis],
  ))) {
    issue(issues, `${prefix}machine-limits-exceeded`, 'Position is outside the stated machine-coordinate limits.', moveIndex, position)
  }
}

function quantize(point: ToolpathCoordinate): ToolpathCoordinate | undefined {
  try {
    return {
      x: Number(formatCoordinate(point.x)),
      y: Number(formatCoordinate(point.y)),
      z: Number(formatCoordinate(point.z)),
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return undefined
  }
}

function feedIsValid(feedRate: number): boolean {
  try {
    formatFeed(feedRate)
    return true
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return false
  }
}

interface SegmentContext {
  readonly safety: ConfirmedContext
  readonly parameters: PostprocessSafetyInput['parameters']
  readonly issues: PostprocessorIssue[]
  readonly index: number
  readonly quantized: boolean
}

function validateSegment(
  start: ToolpathCoordinate,
  end: ToolpathCoordinate,
  move: ToolpathMove,
  context: SegmentContext,
): void {
  const { safety, parameters, issues, index, quantized } = context
  const prefix = quantized ? 'quantized-' : ''
  const xyChanged = start.x !== end.x || start.y !== end.y
  const zChanged = start.z !== end.z

  if (move.kind === 'rapid') {
    if (xyChanged && zChanged) {
      issue(issues, `${prefix}rapid-simultaneous-axes`, 'Rapid motion cannot change XY and Z simultaneously.', index, end)
    }
    if (start.z < parameters.retractZ || end.z < parameters.retractZ) {
      issue(issues, `${prefix}rapid-below-retract`, 'Rapid motion must remain at or above retractZ.', index, end)
    }
    if (end.z < start.z) {
      issue(issues, `${prefix}rapid-downward`, 'Downward rapid motion is not allowed for facing.', index, end)
    }
    if (!withinBounds(start, safety.rapidEnvelope) || !withinBounds(end, safety.rapidEnvelope)) {
      issue(issues, `${prefix}rapid-envelope-exceeded`, 'The entire rapid segment must be within the confirmed rapid envelope.', index, end)
    }
  } else if (move.kind === 'linear') {
    for (const facingIssue of validateFacingLinearSegment(start, end, parameters)) {
      issue(issues, `${prefix}${facingIssue.code}`, facingIssue.message, index, end)
    }
    if (quantized && start.z < 0 && end.z < 0 && start.y !== end.y &&
      quantizedStepoverExceeded(start.y, end.y, parameters.stepover)) {
      issue(issues, 'quantized-stepover-exceeded', 'Rounded Y cutting transition exceeds the specified stepover.', index, end)
    }
  } else {
    issue(issues, 'move-kind-invalid', 'Unknown motion kind.', index, end)
  }
}

/**
 * Checks only the declared bounds and confirmations; it neither proves
 * collision freedom nor authorizes NC generation.
 */
export function validatePostprocessSafety(input: PostprocessSafetyInput): PostprocessSafetyResult {
  const issues: PostprocessorIssue[] = []
  const validation = validateFacing(input.parameters)
  for (const error of validation.errors) {
    issues.push({ code: 'parameters-invalid', field: error.field, message: error.message })
  }

  const safety = input.safety
  const contextValid = validateContext(safety, issues)
  if (!validation.valid || !contextValid) {
    return { ok: false, issues }
  }

  const parameters = input.parameters
  const expectedDepth = quantize({ x: 0, y: 0, z: -parameters.depth })
  if (!expectedDepth || expectedDepth.z !== -parameters.depth) {
    issue(issues, 'depth-unrepresentable', 'Final depth must be exactly representable to three decimal places.')
  }
  const initial = safety.initialPosition.position
  validatePosition(initial, safety, issues, undefined, false)
  if (initial.z < parameters.safeZ) {
    issue(issues, 'initial-height-insufficient', 'The confirmed initial Z must be at or above safeZ.', undefined, initial)
  }

  let previous: ToolpathCoordinate | undefined = initial
  // The actual starting position is not emitted or rounded by the postprocessor.
  let quantizedPrevious: ToolpathCoordinate | undefined = initial
  let finalDepthCut = false
  let quantizedFinalDepthCut = false

  input.toolpath.moves.forEach((move, index) => {
    const end: ToolpathCoordinate = { x: move.x, y: move.y, z: move.z }
    if (!isFinitePosition(end)) {
      issue(issues, 'coordinate-invalid', 'Motion coordinates must be finite.', index, end)
      previous = undefined
      quantizedPrevious = undefined
      return
    }
    const rounded = quantize(end)
    if (!rounded) {
      issue(issues, 'coordinate-unrepresentable', 'Motion coordinates must be representable at output precision.', index, end)
    }
    if (move.kind === 'linear' && !feedIsValid(move.feedRate)) {
      issue(issues, 'feed-invalid', 'Linear feed must be positive and representable at output precision.', index, end)
    }
    validatePosition(end, safety, issues, index, false)
    if (previous) {
      validateSegment(previous, end, move, { safety, parameters, issues, index, quantized: false })
      if (move.kind === 'linear' && previous.z === -parameters.depth && end.z === -parameters.depth &&
        (previous.x !== end.x || previous.y !== end.y)) finalDepthCut = true
    } else {
      issue(issues, 'segment-start-unknown', 'Previous motion endpoint is not known.', index, end)
    }

    if (rounded) {
      validatePosition(rounded, safety, issues, index, true)
      if (quantizedPrevious) {
        validateSegment(quantizedPrevious, rounded, move, { safety, parameters, issues, index, quantized: true })
        if (previous && (previous.x !== end.x || previous.y !== end.y || previous.z !== end.z) &&
          quantizedPrevious.x === rounded.x && quantizedPrevious.y === rounded.y && quantizedPrevious.z === rounded.z) {
          issue(issues, 'quantized-move-collapsed', 'A distinct motion disappears after rounding.', index, rounded)
        }
        if (move.kind === 'linear' && quantizedPrevious.z === -parameters.depth && rounded.z === -parameters.depth &&
          (quantizedPrevious.x !== rounded.x || quantizedPrevious.y !== rounded.y)) quantizedFinalDepthCut = true
      } else {
        issue(issues, 'quantized-segment-start-unknown', 'Previous output endpoint is not known.', index, rounded)
      }
    }
    previous = end
    quantizedPrevious = rounded
  })

  if (input.toolpath.moves.length === 0 || !previous || previous.z < parameters.safeZ ||
    !quantizedPrevious || quantizedPrevious.z < parameters.safeZ) {
    issue(issues, 'final-height-insufficient', 'The final position must be known and at or above safeZ before and after rounding.')
  }
  if (!finalDepthCut || !quantizedFinalDepthCut) {
    issue(issues, 'final-depth-not-cut', 'A nonzero XY cutting move must reach the requested final depth before and after rounding.')
  }

  return issues.length === 0 ? { ok: true } : { ok: false, issues }
}
