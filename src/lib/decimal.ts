/** "70,9" and "30": a decimal with the comma it is written with here, two places at most. */
export function writeDecimal(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}
