import { DEFAULT_GENERIC_GCODE_OPTIONS } from '../../postprocessors/generic/types'
import type { GenericControllerSupport, GenericFacingPostprocessorInput } from '../../postprocessors/generic/types'
import type { PostprocessorIssue } from '../../postprocessors/generic/types'
import { postprocessFacing } from '../../postprocessors/generic/postprocessFacing'
import type { FacingPlan } from './planning'

export interface PostprocessForm {
  controller: GenericControllerSupport
  spindleOn: boolean
  clockwiseConfirmed: boolean
  spindleCommandsConfirmed: boolean
  readinessProcedureConfirmed: boolean
  externalManagementConfirmed: boolean
  fileName: string
}

export function emptyPostprocessForm(): PostprocessForm {
  return {
    controller: { G21: false, G90: false, G17: false, G0: false, G1: false, M2: false, S: false, M3: false, M5: false },
    spindleOn: false, clockwiseConfirmed: false, spindleCommandsConfirmed: false,
    readinessProcedureConfirmed: false, externalManagementConfirmed: false, fileName: '',
  }
}

export type PostprocessFormResult =
  | { readonly ok: true; readonly input: GenericFacingPostprocessorInput }
  | { readonly ok: false; readonly errors: readonly string[] }

export function buildPostprocessInput(plan: FacingPlan, form: PostprocessForm): PostprocessFormResult {
  return {
    ok: true,
    input: {
      parameters: plan.parameters,
      toolpath: plan.toolpath,
      safety: {
        initialPosition: { coordinateSystem: 'work', position: plan.initialPosition, confirmed: true },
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
        initialPosition: '初期位置',
      }
      const field = issue.field ? fields[issue.field] ?? issue.field : ''
      const messages: Record<string, string> = {
        'initial-position-unverified': '初期XYZ位置を確認してください。',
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
