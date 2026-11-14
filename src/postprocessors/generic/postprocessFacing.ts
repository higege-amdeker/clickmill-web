import type { Toolpath } from '../../domain/models/Toolpath'
import { formatCoordinate, formatFeed, formatSpindleSpeed } from './formatNumber'
import { sanitizeNcFileName } from './sanitizeNcFileName'
import type { GenericFacingPostprocessorInput, PostprocessorIssue, PostprocessorResult } from './types'
import { validatePostprocessSafety } from './validatePostprocessSafety'

function serialize(toolpath: Toolpath, spindleSpeed: string | undefined): string {
  const lines = ['G21 G90 G17']
  if (spindleSpeed !== undefined) lines.push(`S${spindleSpeed} M3`)

  for (const move of toolpath.moves) {
    const coordinates = `X${formatCoordinate(move.x)} Y${formatCoordinate(move.y)} Z${formatCoordinate(move.z)}`
    if (move.kind === 'rapid') {
      lines.push(`G0 ${coordinates}`)
    } else {
      lines.push(`G1 ${coordinates} F${formatFeed(move.feedRate)}`)
    }
  }

  if (spindleSpeed !== undefined) lines.push('M5')
  lines.push('M2')
  return `${lines.join('\n')}\n`
}

/**
 * Produces a generic draft only after validating declared setup and controller
 * support. The result is not proof of machine safety or spindle readiness.
 */
export function postprocessFacing(input: GenericFacingPostprocessorInput): PostprocessorResult {
  const issues: PostprocessorIssue[] = []
  if (!input || !input.toolpath || !Array.isArray(input.toolpath.moves) || !input.parameters) {
    return { ok: false, issues: [{ code: 'input-invalid', message: 'Facing parameters and a toolpath are required.' }] }
  }
  if (input.toolpath.moves.length === 0) {
    return { ok: false, issues: [{ code: 'toolpath-empty', message: 'An empty toolpath cannot be postprocessed.' }] }
  }
  for (let index = 0; index < input.toolpath.moves.length; index += 1) {
    const move = input.toolpath.moves[index]
    if (!move || typeof move !== 'object') {
      return { ok: false, issues: [{ code: 'move-invalid', message: 'Every toolpath move must be present.', moveIndex: index }] }
    }
  }

  const options = input.options
  if (!options || options.coordinateDecimals !== 3 || options.fileExtension !== '.nc' ||
    typeof options.outputSpindleCommands !== 'boolean' ||
    (options.clockwiseSpindleConfirmed !== undefined && typeof options.clockwiseSpindleConfirmed !== 'boolean') ||
    (options.controllerSpindleCommandsVerified !== undefined && typeof options.controllerSpindleCommandsVerified !== 'boolean')) {
    issues.push({ code: 'options-invalid', message: 'Generic postprocessor options are invalid.' })
  }

  let configuredSpindleSpeed: string | undefined
  if (options?.spindleRpm !== undefined) {
    try {
      configuredSpindleSpeed = formatSpindleSpeed(options.spindleRpm)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      issues.push({ code: 'spindle-speed-invalid', message: error.message })
    }
  } else if (options?.outputSpindleCommands === true) {
    issues.push({ code: 'spindle-speed-invalid', message: 'A positive integer spindle speed is required.' })
  }

  let fileName: string | undefined
  if (typeof input.fileName !== 'string') {
    issues.push({ code: 'filename-invalid', message: 'An NC filename is required.' })
  } else {
    try {
      fileName = sanitizeNcFileName(input.fileName)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      issues.push({ code: 'filename-invalid', message: error.message })
    }
  }
  if (issues.length > 0) return { ok: false, issues }

  const toolpath: Toolpath = { moves: input.toolpath.moves.map((move) => ({ ...move })) }
  const safetyResult = validatePostprocessSafety({
    toolpath,
    parameters: { ...input.parameters },
    safety: input.safety,
  })
  if (!safetyResult.ok) return { ok: false, issues: safetyResult.issues }

  for (const command of ['G21', 'G90', 'G17', 'G0', 'G1', 'M2'] as const) {
    if (input.controllerSupport?.[command] !== true) {
      issues.push({ code: 'controller-command-unconfirmed', field: command, message: `Controller support for ${command} must be confirmed.` })
    }
  }
  if (input.spindleOperation?.readinessProcedureConfirmed !== true) {
    issues.push({ code: 'spindle-procedure-unconfirmed', message: 'A spindle readiness procedure must be confirmed.' })
  }

  if (options.outputSpindleCommands) {
    if (options.clockwiseSpindleConfirmed !== true || options.controllerSpindleCommandsVerified !== true) {
      issues.push({ code: 'spindle-mode-unconfirmed', message: 'Clockwise spindle mode and controller support must be confirmed.' })
    }
    for (const command of ['S', 'M3', 'M5'] as const) {
      if (input.controllerSupport?.[command] !== true) {
        issues.push({ code: 'controller-command-unconfirmed', field: command, message: `Controller support for ${command} must be confirmed.` })
      }
    }
  } else if (input.spindleOperation?.externalManagementConfirmed !== true) {
    issues.push({ code: 'external-spindle-unconfirmed', message: 'External spindle management must be confirmed when spindle commands are disabled.' })
  }
  if (issues.length > 0) return { ok: false, issues }

  if (fileName === undefined) {
    return { ok: false, issues: [{ code: 'filename-invalid', message: 'An NC filename is required.' }] }
  }
  if (options.outputSpindleCommands && configuredSpindleSpeed === undefined) {
    return { ok: false, issues: [{ code: 'spindle-speed-invalid', message: 'A positive integer spindle speed is required.' }] }
  }
  try {
    return {
      ok: true,
      fileName,
      ncText: serialize(toolpath, options.outputSpindleCommands ? configuredSpindleSpeed : undefined),
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { ok: false, issues: [{ code: 'formatting-error', message: error.message }] }
  }
}
