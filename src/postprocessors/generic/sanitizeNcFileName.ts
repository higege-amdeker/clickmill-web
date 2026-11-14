const reservedDeviceName = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)$/i
const invalidFileNameCharacter = /[<>:"/\\|?*]/u
const unpairedSurrogate = /[\uD800-\uDFFF]/u

/**
 * Produces a single portable filename, rejecting unsafe input instead of
 * silently changing it. The optional existing extension is normalized to .nc.
 */
export function sanitizeNcFileName(input: string): string {
  if (
    input.length === 0 ||
    input.length > 255 ||
    invalidFileNameCharacter.test(input) ||
    Array.from(input).some((character) => {
      const code = character.charCodeAt(0)
      return code <= 0x1f || (code >= 0x7f && code <= 0x9f)
    }) ||
    unpairedSurrogate.test(input)
  ) {
    throw new RangeError('Invalid NC filename.')
  }

  const stem = /\.nc$/i.test(input) ? input.slice(0, -3) : input
  const deviceName = stem.split('.')[0].trimEnd()
  if (
    stem.trim().length === 0 ||
    /[. ]$/u.test(stem) ||
    reservedDeviceName.test(deviceName)
  ) {
    throw new RangeError('Invalid NC filename.')
  }

  const fileName = `${stem}.nc`
  if (new TextEncoder().encode(fileName).length > 255) {
    throw new RangeError('NC filename exceeds 255 UTF-8 bytes.')
  }
  return fileName
}
