import { generateFacingToolpath } from '../../domain/facing/generateFacingToolpath'
import type { FacingParameters } from '../../domain/models/FacingParameters'
import type { Toolpath } from '../../domain/models/Toolpath'

export interface FacingPlan {
  readonly toolpath: Toolpath
  readonly parameters: FacingParameters
}

export type PlanningResult =
  | { readonly ok: true; readonly plan: FacingPlan }
  | { readonly ok: false; readonly errors: readonly string[] }

export function createFacingPlan(parameters: FacingParameters): PlanningResult {
  const result = generateFacingToolpath(parameters)
  if (!result.ok) return { ok: false, errors: result.errors.map((error) => error.message) }
  if (!result.toolpath.moves.every((move) => Number.isFinite(move.x) && Number.isFinite(move.y) && Number.isFinite(move.z))) {
    return { ok: false, errors: ['生成された工具経路の座標を表示できません。'] }
  }
  return { ok: true, plan: { toolpath: result.toolpath, parameters: { ...parameters } } }
}
