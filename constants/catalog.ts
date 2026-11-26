export const categories = [
  'All',
  'Kurtis',
  'Sarees',
  'Sets',
  'Dupattas',
  'Shirts',
  'Other',
] as const;

export type Category = (typeof categories)[number];

export function formatCurrency(amount: number) {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function calculateMargin(cost: number, sell: number) {
  return sell > 0 ? Math.round(((sell - cost) / sell) * 100) : 0;
}
