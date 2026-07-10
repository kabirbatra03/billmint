import { productVisual } from './product-display';

describe('productVisual', () => {
  it('maps a known category to its icon', () => {
    expect(productVisual('Kurtis').icon).toBe('shopping-bag');
    expect(productVisual('Sarees').icon).toBe('gift');
  });

  it('falls back for an unknown category', () => {
    expect(productVisual('Widgets').icon).toBe('package');
  });

  it('falls back for null / undefined', () => {
    expect(productVisual(null).icon).toBe('package');
    expect(productVisual(undefined).icon).toBe('package');
  });

  it('always returns all three visual fields', () => {
    const v = productVisual('Sets');
    expect(v.icon).toBeTruthy();
    expect(v.tint).toBeTruthy();
    expect(v.tintBg).toBeTruthy();
  });
});
