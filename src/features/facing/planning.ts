import { generateFacingToolpath } from '../../domain/facing/generateFacingToolpath'
import type { FacingParameters } from '../../domain/models/FacingParameters'
import type { Toolpath, ToolpathCoordinate } from '../../domain/models/Toolpath'

export interface PlanningForm {
  initialX: string
  initialY: string
  initialZ: string
  maxScanlines: string
  maxDepthPasses: string
  maxMoves: string
  initialConfirmed: boolean
  accessVerified: boolean
}

export const emptyPlanningForm: PlanningForm = {
  initialX: '', initialY: '', initialZ: '', maxScanlines: '', maxDepthPasses: '', maxMoves: '',
  initialConfirmed: false, accessVerified: false,
}

export interface FacingPlan {
  readonly toolpath: Toolpath
  readonly initialPosition: ToolpathCoordinate
  readonly parameters: FacingParameters
}

export type PlanningResult =
  | { readonly ok: true; readonly plan: FacingPlan }
  | { readonly ok: false; readonly errors: readonly string[] }

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
const numberFromText = (text: string): number =>
  decimal.test(text.trim()) ? Number(text) : NaN

export function createFacingPlan(parameters: FacingParameters, form: PlanningForm): PlanningResult {
  const initialPosition = {
    x: numberFromText(form.initialX), y: numberFromText(form.initialY), z: numberFromText(form.initialZ),
  }
  const limits = {
    maxScanlines: numberFromText(form.maxScanlines),
    maxDepthPasses: numberFromText(form.maxDepthPasses),
    maxMoves: numberFromText(form.maxMoves),
  }
  const errors: string[] = []
  if (!Object.values(initialPosition).every(Number.isFinite)) errors.push('初期位置XYZに有限の数値を入力してください。')
  if (!form.initialConfirmed) errors.push('初期位置の確認が必要です。')
  if (!form.accessVerified) errors.push('初期アクセス経路の確認が必要です。')
  if (!Object.values(limits).every((value) => Number.isSafeInteger(value) && value > 0)) {
    errors.push('リソース上限は正の整数で入力してください。')
  } else if (limits.maxScanlines > 2000 || limits.maxDepthPasses > 1000 || limits.maxMoves > 10000) {
    errors.push('画面処理上限（走査線2000、深さ1000、移動10000）を超えています。')
  }
  if (errors.length > 0) return { ok: false, errors }

  const result = generateFacingToolpath(parameters, {
    initialState: { ...initialPosition, accessVerified: form.accessVerified },
    limits,
  })
  if (!result.ok) return { ok: false, errors: result.errors.map((error) => error.message) }
  if (!result.toolpath.moves.every((move) => Number.isFinite(move.x) && Number.isFinite(move.y) && Number.isFinite(move.z))) {
    return { ok: false, errors: ['生成された工具経路の座標を表示できません。'] }
  }
  return { ok: true, plan: { toolpath: result.toolpath, initialPosition, parameters: { ...parameters } } }
}
