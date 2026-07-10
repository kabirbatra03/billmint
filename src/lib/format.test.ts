import { formatPaise, rupeesToPaise, marginLabel, isLowStock } from './format';

describe('formatPaise', () => {
  it('formats whole rupees with no decimals', () => {
    expect(formatPaise(175000)).toBe('₹1,750');
    expect(formatPaise(0)).toBe('₹0');
  });

  it('uses Indian digit grouping (lakh style)', () => {
    expect(formatPaise(16000000)).toBe('₹1,60,000'); // ₹1,60,000 not ₹160,000
  });

  it('shows paise only when there is a fractional part', () => {
    expect(formatPaise(150)).toBe('₹1.50');
    expect(formatPaise(175050)).toBe('₹1,750.50');
  });

  it('rounds sub-paise noise to the nearest paise', () => {
    expect(formatPaise(149.6)).toBe('₹1.50');
  });
});

describe('rupeesToPaise', () => {
  it('converts a plain rupee string to integer paise', () => {
    expect(rupeesToPaise('1750')).toBe(175000);
    expect(rupeesToPaise('1750.50')).toBe(175050);
  });

  it('strips currency symbols and separators', () => {
    expect(rupeesToPaise('₹1,750')).toBe(175000);
  });

  it('accepts a number directly', () => {
    expect(rupeesToPaise(1750)).toBe(175000);
  });

  it('returns 0 for junk / empty input', () => {
    expect(rupeesToPaise('abc')).toBe(0);
    expect(rupeesToPaise('')).toBe(0);
  });

  it('round-trips with formatPaise', () => {
    expect(formatPaise(rupeesToPaise('2,499.99'))).toBe('₹2,499.99');
  });
});

describe('marginLabel', () => {
  it('computes a positive margin', () => {
    expect(marginLabel(100000, 175000)).toBe('+75%');
  });

  it('computes a negative margin (selling below cost)', () => {
    expect(marginLabel(200000, 100000)).toBe('-50%');
  });

  it('returns empty string when cost is unknown', () => {
    expect(marginLabel(0, 175000)).toBe('');
  });
});

describe('isLowStock', () => {
  it('is true at or below the threshold', () => {
    expect(isLowStock(3, 5)).toBe(true);
    expect(isLowStock(5, 5)).toBe(true);
  });

  it('is false above the threshold', () => {
    expect(isLowStock(6, 5)).toBe(false);
  });
});
