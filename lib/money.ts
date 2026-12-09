export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON * Math.max(1, Math.abs(value))) * 100) / 100;
}

export function productGstRate(value: unknown) {
  const rate = typeof value === 'string' && value.endsWith('%') ? Number(value.slice(0, -1)) : value;
  return typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 0;
}

export function* invoiceLineAmounts(
  lines: readonly { total: number; taxRate?: number }[], subtotal: number, discountAmount: number,
) {
  let runningSubtotal = 0;
  let allocatedDiscount = 0;

  for (const line of lines) {
    runningSubtotal = roundMoney(runningSubtotal + line.total);
    // Round cumulative shares so the last line accounts for any remainder.
    const discountThroughLine = subtotal ? roundMoney(discountAmount * (runningSubtotal / subtotal)) : 0;
    const lineDiscount = roundMoney(discountThroughLine - allocatedDiscount);
    const taxableAmount = roundMoney(line.total - lineDiscount);
    yield { taxableAmount, taxAmount: roundMoney(taxableAmount * (line.taxRate ?? 0) / 100) };
    allocatedDiscount = discountThroughLine;
  }
}

export function invoiceTotals(lines: readonly { total: number; taxRate?: number }[], discountPercent: number) {
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.total, 0));
  const discountAmount = roundMoney(subtotal * discountPercent / 100);
  const firstRate = lines[0]?.taxRate ?? 0;
  const taxRate = lines.every((line) => (line.taxRate ?? 0) === firstRate) ? firstRate : 0;
  let taxAmount = 0;
  for (const line of invoiceLineAmounts(lines, subtotal, discountAmount)) taxAmount += line.taxAmount;
  taxAmount = roundMoney(taxAmount);
  return { subtotal, discountAmount, taxAmount, taxRate, total: roundMoney(subtotal - discountAmount + taxAmount) };
}
