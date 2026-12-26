import type { FacingParameters } from '../../domain/models/FacingParameters'
import { validateFacing } from '../../domain/validation/validateFacing'

export type FacingField = keyof FacingParameters
export type FacingFormValues = Record<FacingField, string>
export type FacingFieldErrors = Partial<Record<FacingField, string>>

export const facingFields: readonly { key: FacingField; label: string; unit: string }[] = [
  { key: 'width', label: 'ワーク幅', unit: 'mm' },
  { key: 'height', label: 'ワーク長さ', unit: 'mm' },
  { key: 'toolDiameter', label: '工具径', unit: 'mm' },
  { key: 'stepover', label: 'ピックフィード', unit: 'mm' },
  { key: 'depth', label: '総切込み深さ', unit: 'mm' },
  { key: 'stepdown', label: '1回の最大切込み', unit: 'mm' },
  { key: 'safeZ', label: '安全高さ', unit: 'mm' },
  { key: 'retractZ', label: '退避高さ', unit: 'mm' },
  { key: 'feedXY', label: 'XY切削送り', unit: 'mm/min' },
  { key: 'feedZ', label: 'Z切削送り', unit: 'mm/min' },
  { key: 'spindleRPM', label: '主軸回転数', unit: 'rpm' },
]

export const emptyFacingForm: FacingFormValues = {
  width: '', height: '', toolDiameter: '', stepover: '', depth: '', stepdown: '',
  safeZ: '', retractZ: '', feedXY: '', feedZ: '', spindleRPM: '',
}

export type FacingFormResult =
  | { readonly ok: true; readonly parameters: FacingParameters }
  | { readonly ok: false; readonly errors: FacingFieldErrors }

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/

export function positiveFacingNumber(text: string): number | null {
  const trimmed = text.trim()
  const value = decimal.test(trimmed) ? Number(trimmed) : NaN
  return Number.isFinite(value) && value > 0 ? value : null
}

export function validateFacingForm(values: FacingFormValues): FacingFormResult {
  const errors: FacingFieldErrors = {}
  const parse = (field: FacingField): number => {
    const text = values[field].trim()
    const value = decimal.test(text) ? Number(text) : NaN
    if (!Number.isFinite(value)) errors[field] = '有限の数値を入力してください。'
    return value
  }
  const parameters: FacingParameters = {
    width: parse('width'),
    height: parse('height'),
    toolDiameter: parse('toolDiameter'),
    stepover: parse('stepover'),
    depth: parse('depth'),
    stepdown: parse('stepdown'),
    safeZ: parse('safeZ'),
    retractZ: parse('retractZ'),
    feedXY: parse('feedXY'),
    feedZ: parse('feedZ'),
    spindleRPM: parse('spindleRPM'),
  }
  const validation = validateFacing(parameters)
  for (const error of validation.errors) {
    const field = facingFields.find((item) => item.key === error.field)?.key
    if (!field || errors[field]) continue
    if (error.code === 'exceeds-tool-diameter') errors[field] = '工具径以下にしてください。'
    else if (error.code === 'below-retract-height') errors[field] = '退避高さ以上にしてください。'
    else errors[field] = '0より大きい値を入力してください。'
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, parameters }
}
