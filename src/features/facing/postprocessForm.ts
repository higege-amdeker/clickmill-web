import { DEFAULT_GENERIC_GCODE_OPTIONS } from '../../postprocessors/generic/types'
import type { GenericFacingPostprocessorInput } from '../../postprocessors/generic/types'
import type { PostprocessorIssue } from '../../postprocessors/generic/types'
import { postprocessFacing } from '../../postprocessors/generic/postprocessFacing'
import type { FacingPlan } from './planning'

export interface PostprocessForm {
  spindleOn: boolean
  clockwiseConfirmed: boolean
  readinessProcedureConfirmed: boolean
  externalManagementConfirmed: boolean
  fileName: string
}

export function emptyPostprocessForm(): PostprocessForm {
  return {
    spindleOn: false, clockwiseConfirmed: false,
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
      options: {
        ...DEFAULT_GENERIC_GCODE_OPTIONS,
        outputSpindleCommands: form.spindleOn,
        spindleRpm: plan.parameters.spindleRPM,
        clockwiseSpindleConfirmed: form.clockwiseConfirmed,
      },
      fileName: form.fileName,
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
      const messages: Record<string, string> = {
        'spindle-procedure-unconfirmed': '主軸準備手順の確認が必要です。',
        'external-spindle-unconfirmed': '外部での主軸管理の確認が必要です。',
        'spindle-mode-unconfirmed': '時計回りM3を確認してください。',
        'spindle-speed-invalid': '主軸回転数は正の整数で入力してください。',
        'filename-invalid': 'NCファイル名を確認してください（空欄、パス、予約名などは使用できません）。',
      }
      const location = issue.moveIndex === undefined ? '' : `（移動 ${issue.moveIndex + 1}）`
      return `検証エラー${location}：${messages[issue.code] ?? `${issue.code}: ${issue.message}`}`
    }
  }
  return result
}
