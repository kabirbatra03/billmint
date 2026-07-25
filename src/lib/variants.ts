// Shared helpers for the flexible variant model. A product has 0..N options
// (Size, Color, Weight, …); each ProductVariant is one combination, may carry a
// per-variant price override, and has a denormalized display `label`.
import type { Product, ProductVariant } from '@/types/db';

type PriceProduct = Pick<Product, 'sell_paise' | 'cost_paise'>;
type PriceVariant = Pick<ProductVariant, 'sell_paise' | 'cost_paise'>;

/** Display label for a variant: the stored `label`, else the joined attribute
 *  values, else the legacy size/color — falling back to "Default" for a simple
 *  variant. The one place that turns a variant into human text. */
export function variantLabel(variant: Pick<ProductVariant, 'label' | 'attributes' | 'size' | 'color'>): string {
  if (variant.label && variant.label.trim()) return variant.label;
  const attrs = variant.attributes ? Object.values(variant.attributes).filter(Boolean) : [];
  if (attrs.length > 0) return attrs.join(' · ');
  const legacy = [variant.size, variant.color].filter(Boolean).join(' · ');
  return legacy || 'Default';
}

/** Whether a product has selectable variants (dimensions like size/colour) and
 *  should route through the variant picker, vs a simple item added directly. */
export function hasVariants(product: Pick<Product, 'options'>): boolean {
  return (product.options?.length ?? 0) > 0;
}

/** One-line summary of a product's dimensions, e.g. "3 sizes · 2 colours".
 *  Empty string for a simple product. Speaks the vendor's own dimension names. */
export function optionsSummary(product: Pick<Product, 'options'>): string {
  return (product.options ?? [])
    .filter((o) => o.values.length > 0)
    .map((o) => `${o.values.length} ${o.name.toLowerCase()}${o.values.length === 1 ? '' : 's'}`)
    .join(' · ');
}

/** Effective sell price (paise) for a variant: its override when set, else the
 *  product's default price. The single source of truth for per-variant pricing —
 *  use this everywhere a line price is computed (cart, bill review, invoices). */
export function variantSellPaise(product: PriceProduct, variant?: PriceVariant | null): number {
  return variant?.sell_paise ?? product.sell_paise;
}

/** Effective cost price (paise) for a variant: its override when set, else the
 *  product's default cost. Used for margin/profit calculations. */
export function variantCostPaise(product: PriceProduct, variant?: PriceVariant | null): number {
  return variant?.cost_paise ?? product.cost_paise;
}
