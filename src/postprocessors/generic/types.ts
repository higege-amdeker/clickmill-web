/**
 * Formatting and optional spindle settings for a generic postprocessor.
 * Controller support and spindle approval must be checked before use.
 */
export interface GenericGCodeOptions {
  readonly coordinateDecimals: 3
  readonly fileExtension: '.nc'
  readonly outputSpindleCommands: boolean
  readonly spindleRpm?: number
  readonly clockwiseSpindleConfirmed?: boolean
  readonly controllerSpindleCommandsVerified?: boolean
}
