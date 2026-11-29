/**
 * Test names, file names and server-provided strings are untrusted. Printed with a line break in them they could
 * start a line of their own, which CI systems read as a command (`::error::…`).
 */
export function oneLine(text: string): string {
  return String(text).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
}
