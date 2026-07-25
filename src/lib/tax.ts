// GST for a bill. Listed prices are tax-EXCLUSIVE: the rate rides on each
// product and is added on top at billing time, so a ₹1,750 kurti at 5% bills
// at ₹1,837.50. The same functions run on the client (to show the breakdown)
// and in the invoices API (which recomputes, and is authoritative).

/** Rates a vendor can pick, as whole percents. */
export const GST_RATES = [0, 5, 12, 18, 28] as const;

/** "5%" -> 5, "  12 % " -> 12, junk -> 0. */
export function parseGstRate(input: string | number | null | undefined): number {
  if (typeof input === 'number') return Number.isFinite(input) ? Math.max(0, Math.round(input)) : 0;
  const n = parseInt(String(input ?? '').replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/** 5 -> "5%" */
export const formatGstRate = (rate: number) => `${rate}%`;

export type TaxableLine = { qty: number; unit_price_paise: number; gst_rate?: number | null };

/** Per-line result, in line order: what it was taxed on and what tax it bore. */
export type LineTax = { subtotalPaise: number; discountPaise: number; taxablePaise: number; taxPaise: number; rate: number };

export type BillTotals = {
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  totalPaise: number;
  /** Tax grouped by rate, ascending — the "GST 5%: ₹87.50" breakdown rows. */
  byRate: { rate: number; taxablePaise: number; taxPaise: number }[];
  lines: LineTax[];
};

/**
 * Total a bill. A discount is taken off the goods BEFORE tax (the customer is
 * taxed on what they actually pay), and is spread across lines in proportion to
 * their value so mixed-rate bills tax the right base. The last line absorbs any
 * rounding remainder, so the spread always sums back to `discountPaise`.
 */
export function computeBillTotals(lines: TaxableLine[], discountPaise = 0): BillTotals {
  const subtotals = lines.map((l) => l.qty * l.unit_price_paise);
  const subtotalPaise = subtotals.reduce((s, v) => s + v, 0);
  const discount = Math.min(Math.max(Math.round(discountPaise), 0), subtotalPaise);

  let allocated = 0;
  const perLine: LineTax[] = lines.map((line, i) => {
    const lineSubtotal = subtotals[i];
    const isLast = i === lines.length - 1;
    // Proportional share, with the final line taking the remainder so rounding
    // never loses or invents a paisa.
    const share = isLast
      ? discount - allocated
      : subtotalPaise > 0
        ? Math.round((lineSubtotal * discount) / subtotalPaise)
        : 0;
    allocated += share;
    const taxablePaise = Math.max(lineSubtotal - share, 0);
    const rate = Math.max(Math.round(line.gst_rate ?? 0), 0);
    return {
      subtotalPaise: lineSubtotal,
      discountPaise: share,
      taxablePaise,
      taxPaise: Math.round((taxablePaise * rate) / 100),
      rate,
    };
  });

  const taxPaise = perLine.reduce((s, l) => s + l.taxPaise, 0);

  const grouped = new Map<number, { rate: number; taxablePaise: number; taxPaise: number }>();
  for (const l of perLine) {
    if (l.rate === 0) continue; // a 0% line adds no row to the breakdown
    const row = grouped.get(l.rate) ?? { rate: l.rate, taxablePaise: 0, taxPaise: 0 };
    row.taxablePaise += l.taxablePaise;
    row.taxPaise += l.taxPaise;
    grouped.set(l.rate, row);
  }

  return {
    subtotalPaise,
    discountPaise: discount,
    taxPaise,
    totalPaise: subtotalPaise - discount + taxPaise,
    byRate: [...grouped.values()].sort((a, b) => a.rate - b.rate),
    lines: perLine,
  };
}
