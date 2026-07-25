import { computeBillTotals, parseGstRate, formatGstRate } from './tax';

describe('parseGstRate', () => {
  it('reads the picker labels', () => {
    expect(parseGstRate('5%')).toBe(5);
    expect(parseGstRate('28%')).toBe(28);
    expect(parseGstRate('0%')).toBe(0);
  });

  it('passes numbers through and floors junk to 0', () => {
    expect(parseGstRate(12)).toBe(12);
    expect(parseGstRate('')).toBe(0);
    expect(parseGstRate(null)).toBe(0);
    expect(parseGstRate(-5)).toBe(0);
  });

  it('round-trips through formatGstRate', () => {
    expect(parseGstRate(formatGstRate(18))).toBe(18);
  });
});

describe('computeBillTotals', () => {
  it('adds tax on top of the listed price', () => {
    // One ₹1,750 kurti at 5% bills at ₹1,837.50.
    const t = computeBillTotals([{ qty: 1, unit_price_paise: 175000, gst_rate: 5 }]);
    expect(t.subtotalPaise).toBe(175000);
    expect(t.taxPaise).toBe(8750);
    expect(t.totalPaise).toBe(183750);
  });

  it('leaves a 0% bill at its subtotal', () => {
    const t = computeBillTotals([{ qty: 2, unit_price_paise: 50000, gst_rate: 0 }]);
    expect(t.taxPaise).toBe(0);
    expect(t.totalPaise).toBe(100000);
    expect(t.byRate).toEqual([]);
  });

  it('taxes each line at its own rate and groups the breakdown', () => {
    const t = computeBillTotals([
      { qty: 1, unit_price_paise: 100000, gst_rate: 5 },
      { qty: 1, unit_price_paise: 100000, gst_rate: 12 },
      { qty: 1, unit_price_paise: 100000, gst_rate: 5 },
    ]);
    expect(t.taxPaise).toBe(5000 + 12000 + 5000);
    expect(t.byRate).toEqual([
      { rate: 5, taxablePaise: 200000, taxPaise: 10000 },
      { rate: 12, taxablePaise: 100000, taxPaise: 12000 },
    ]);
  });

  it('discounts before tax', () => {
    // ₹1,000 at 10% off = ₹900 taxable, 5% of that is ₹45.
    const t = computeBillTotals([{ qty: 1, unit_price_paise: 100000, gst_rate: 5 }], 10000);
    expect(t.lines[0].taxablePaise).toBe(90000);
    expect(t.taxPaise).toBe(4500);
    expect(t.totalPaise).toBe(94500);
  });

  it('spreads a discount across lines in proportion to their value', () => {
    const t = computeBillTotals(
      [
        { qty: 1, unit_price_paise: 300000, gst_rate: 5 },
        { qty: 1, unit_price_paise: 100000, gst_rate: 5 },
      ],
      40000,
    );
    expect(t.lines.map((l) => l.discountPaise)).toEqual([30000, 10000]);
    expect(t.taxPaise).toBe(Math.round(360000 * 0.05));
  });

  it('never loses a paisa to rounding when the split is uneven', () => {
    const t = computeBillTotals(
      [
        { qty: 1, unit_price_paise: 33333, gst_rate: 5 },
        { qty: 1, unit_price_paise: 33333, gst_rate: 5 },
        { qty: 1, unit_price_paise: 33333, gst_rate: 5 },
      ],
      10000,
    );
    expect(t.lines.reduce((s, l) => s + l.discountPaise, 0)).toBe(10000);
    expect(t.totalPaise).toBe(99999 - 10000 + t.taxPaise);
  });

  it('clamps a discount larger than the bill', () => {
    const t = computeBillTotals([{ qty: 1, unit_price_paise: 50000, gst_rate: 18 }], 90000);
    expect(t.discountPaise).toBe(50000);
    expect(t.taxPaise).toBe(0);
    expect(t.totalPaise).toBe(0);
  });

  it('totals an empty cart to zero', () => {
    expect(computeBillTotals([], 0)).toMatchObject({ subtotalPaise: 0, taxPaise: 0, totalPaise: 0 });
  });
});
