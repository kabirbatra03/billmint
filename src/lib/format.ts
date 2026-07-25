// Money is stored as integer paise everywhere; format only at the edges.

/** 175000 -> "₹1,750". Uses Indian digit grouping. */
export function formatPaise(paise: number): string {
  const rupees = Math.round(paise) / 100;
  const hasFraction = Math.round(paise) % 100 !== 0;
  return (
    '₹' +
    rupees.toLocaleString('en-IN', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}

/** "1750" or "1750.50" (rupees) -> 175000 (paise). Returns 0 for junk. */
export function rupeesToPaise(input: string | number): number {
  const n = typeof input === 'number' ? input : parseFloat(input.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Margin of sell over cost, e.g. "+75%". Empty when cost is 0. */
export function marginLabel(costPaise: number, sellPaise: number): string {
  if (costPaise <= 0) return '';
  const pct = Math.round(((sellPaise - costPaise) / costPaise) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}%`;
}

/** Fallback low-stock threshold for a shop that has never set its own. */
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function isLowStock(qty: number, threshold: number): boolean {
  return qty <= threshold;
}
