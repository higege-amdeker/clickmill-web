import type { FacingParameters } from '../../domain/models/FacingParameters'
import type { ToolpathCoordinate } from '../../domain/models/Toolpath'

interface FacingSegmentIssue {
  readonly code: string
  readonly message: string
}

/** Facing-specific geometry checks, separate from generic movement checks. */
export function validateFacingLinearSegment(
  start: ToolpathCoordinate,
  end: ToolpathCoordinate,
  parameters: FacingParameters,
): readonly FacingSegmentIssue[] {
  const issues: FacingSegmentIssue[] = []
  if ((start.x !== end.x || start.y !== end.y) && start.z !== end.z) {
    issues.push({
      code: 'linear-simultaneous-axes',
      message: 'Facing linear motion cannot change XY and Z simultaneously.',
    })
  }

  const radius = parameters.toolDiameter / 2
  const xMax = parameters.width + radius
  const yMax = parameters.height + radius
  const inFacingRange = (point: ToolpathCoordinate): boolean =>
    point.x >= -radius && point.x <= xMax &&
    point.y >= -radius && point.y <= yMax && point.z >= -parameters.depth

  if (!Number.isFinite(xMax) || !Number.isFinite(yMax) || !inFacingRange(start) || !inFacingRange(end)) {
    issues.push({
      code: 'facing-range-exceeded',
      message: 'Linear segment exceeds the facing XY or depth range.',
    })
  }
  return issues
}
