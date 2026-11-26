export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function discountTotals(subtotal: number, discountPercent: number) {
  const discountAmount = roundMoney(subtotal * discountPercent / 100);
  return { discountAmount, afterDiscount: roundMoney(subtotal - discountAmount) };
}
