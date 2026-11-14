import type { ToolpathCoordinate } from '../../domain/models/Toolpath'
import type { PostprocessSafetyContext, SafetyBounds } from '../../postprocessors/generic/safetyTypes'
import { DEFAULT_GENERIC_GCODE_OPTIONS } from '../../postprocessors/generic/types'
import type { GenericControllerSupport, GenericFacingPostprocessorInput } from '../../postprocessors/generic/types'
import type { PostprocessorIssue } from '../../postprocessors/generic/types'
import { postprocessFacing } from '../../postprocessors/generic/postprocessFacing'
import type { FacingPlan } from './planning'

export type Axis = 'x' | 'y' | 'z'
export type PointText = Record<Axis, string>
export interface BoundsText { min: PointText; max: PointText }
type Confirmations = NonNullable<PostprocessSafetyContext['confirmations']>

export interface PostprocessForm {
  workEnvelope: BoundsText
  rapidEnvelope: BoundsText
  machineLimits: BoundsText
  offset: PointText
  transformConfirmed: boolean
  confirmations: Confirmations
  controller: GenericControllerSupport
  spindleOn: boolean
  clockwiseConfirmed: boolean
  spindleCommandsConfirmed: boolean
  readinessProcedureConfirmed: boolean
  externalManagementConfirmed: boolean
  fileName: string
}

const point = (): PointText => ({ x: '', y: '', z: '' })
const bounds = (): BoundsText => ({ min: point(), max: point() })

export function emptyPostprocessForm(): PostprocessForm {
  return {
    workEnvelope: bounds(), rapidEnvelope: bounds(), machineLimits: bounds(), offset: point(),
    transformConfirmed: false,
    confirmations: {
      workEnvelope: false, externalTravel: false, fixtureClearance: false, rapidClearance: false,
      retractArea: false, workOffset: false, toolLength: false, machineLimits: false,
    },
    controller: { G21: false, G90: false, G17: false, G0: false, G1: false, M2: false, S: false, M3: false, M5: false },
    spindleOn: false, clockwiseConfirmed: false, spindleCommandsConfirmed: false,
    readinessProcedureConfirmed: false, externalManagementConfirmed: false, fileName: '',
  }
}

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/

export type PostprocessFormResult =
  | { readonly ok: true; readonly input: GenericFacingPostprocessorInput }
  | { readonly ok: false; readonly errors: readonly string[] }

export function buildPostprocessInput(plan: FacingPlan, form: PostprocessForm): PostprocessFormResult {
  const errors: string[] = []
  function readPoint(value: PointText, label: string): ToolpathCoordinate {
    function read(axis: Axis): number {
      const text = value[axis].trim()
      const number = decimal.test(text) ? Number(text) : NaN
      if (!Number.isFinite(number)) errors.push(`${label} ${axis.toUpperCase()}に有限の数値を入力してください。`)
      return number
    }
    return { x: read('x'), y: read('y'), z: read('z') }
  }
  function readBounds(value: BoundsText, label: string): SafetyBounds {
    return { min: readPoint(value.min, `${label} 最小`), max: readPoint(value.max, `${label} 最大`) }
  }
  const workEnvelope = readBounds(form.workEnvelope, 'ワーク座標の移動範囲')
  const rapidEnvelope = readBounds(form.rapidEnvelope, '早送り・退避範囲')
  const machineLimits = readBounds(form.machineLimits, '機械座標の移動限界')
  const offset = readPoint(form.offset, 'ワークから機械への変換値')
  if (errors.length > 0) return { ok: false, errors }

  return {
    ok: true,
    input: {
      parameters: plan.parameters,
      toolpath: plan.toolpath,
      safety: {
        initialPosition: { coordinateSystem: 'work', position: plan.initialPosition, confirmed: true },
        workEnvelope, rapidEnvelope, machineLimits,
        workToMachine: { kind: 'translation', offset, confirmed: form.transformConfirmed },
        confirmations: { ...form.confirmations },
      },
      options: {
        ...DEFAULT_GENERIC_GCODE_OPTIONS,
        outputSpindleCommands: form.spindleOn,
        spindleRpm: plan.parameters.spindleRPM,
        clockwiseSpindleConfirmed: form.clockwiseConfirmed,
        controllerSpindleCommandsVerified: form.spindleCommandsConfirmed,
      },
      fileName: form.fileName,
      controllerSupport: { ...form.controller },
      spindleOperation: {
        readinessProcedureConfirmed: form.readinessProcedureConfirmed,
        externalManagementConfirmed: form.externalManagementConfirmed,
      },
    },
  }
}

export function generateNc(plan: FacingPlan, form: PostprocessForm) {
  const built = buildPostprocessInput(plan, form)
  if (!built.ok) return built
  const result = postprocessFacing(built.input)
  if (!result.ok) {
    return {
      ok: false as const,
      errors: result.issues.map(describeIssue),
    }

    function describeIssue(issue: PostprocessorIssue): string {
      const fields: Record<string, string> = {
        workEnvelope: '工具中心の移動範囲', rapidEnvelope: '早送り・退避範囲', machineLimits: '機械移動限界',
        externalTravel: 'ワーク外周への移動', fixtureClearance: '治具・固定具との干渉',
        rapidClearance: '早送り経路のクリアランス', retractArea: '退避領域',
        workOffset: 'ワーク座標系・オフセット', toolLength: '工具長補正',
      }
      const field = issue.field ? fields[issue.field] ?? issue.field : ''
      const messages: Record<string, string> = {
        'confirmation-missing': `${field}の確認が必要です。`,
        'bounds-invalid': `${field}の最小値と最大値を確認してください。`,
        'machine-transform-unverified': '工具長補正を含む座標変換の確認が必要です。',
        'controller-command-unconfirmed': `制御装置の${field}対応を確認してください。`,
        'spindle-procedure-unconfirmed': '主軸準備手順の確認が必要です。',
        'external-spindle-unconfirmed': '外部での主軸管理の確認が必要です。',
        'spindle-mode-unconfirmed': '時計回りM3と主軸指令の制御装置対応の確認が必要です。',
        'spindle-speed-invalid': '主軸回転数は正の整数で入力してください。',
        'filename-invalid': 'NCファイル名を確認してください（空欄、パス、予約名などは使用できません）。',
      }
      const location = issue.moveIndex === undefined ? '' : `（移動 ${issue.moveIndex + 1}）`
      return `検証エラー${location}：${messages[issue.code] ?? `${issue.code}: ${issue.message}`}`
    }
  }
  return result
}
