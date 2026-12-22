/** Money is bigint piasters; format only here, at the edge of the UI. */
export function formatEgp(piasters: bigint): string {
  const neg = piasters < 0n;
  const abs = neg ? -piasters : piasters;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}${whole}.${frac} ج.م`;
}
