import { colors } from '@/theme/tokens';

// The DB stores data, not presentation. This maps a product's category to the
// icon + tints the UI uses, so the look stays consistent as categories grow.
type Visual = { icon: string; tint: string; tintBg: string };

const BY_CATEGORY: Record<string, Visual> = {
  Kurtis: { icon: 'shopping-bag', tint: colors.orange, tintBg: colors.tintOrange },
  Sarees: { icon: 'gift', tint: colors.rose, tintBg: colors.tintTeal },
  Sets: { icon: 'layers', tint: colors.indigo, tintBg: colors.tintIndigo },
  Dupattas: { icon: 'wind', tint: colors.purple, tintBg: colors.tintPurple },
  Shirts: { icon: 'square', tint: colors.sky, tintBg: colors.tintSky },
};

const FALLBACK: Visual = { icon: 'package', tint: colors.teal, tintBg: colors.tintTeal };

export function productVisual(category: string | null | undefined): Visual {
  return (category && BY_CATEGORY[category]) || FALLBACK;
}
