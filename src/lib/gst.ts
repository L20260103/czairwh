/** Screen price, for example $25.00. */
export function formatDollars(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

/** GST is 10%. 25.00 ex GST is 27.50 inc GST, rounded to the cent. */
export function incGstAmount(exGst: number): number {
  if (!Number.isFinite(exGst)) return Number.NaN;
  const cents = Math.round(Math.abs(exGst) * 100);
  const inc = Math.round((cents * 11) / 10);
  return (exGst < 0 ? -inc : inc) / 100;
}

/** One line for a menu, for example $25.00 ex GST · $27.50 inc GST. */
export function formatPricePair(exGst: number): string {
  if (!Number.isFinite(exGst)) return "—";
  return `${formatDollars(exGst)} ex GST · ${formatDollars(incGstAmount(exGst))} inc GST`;
}
