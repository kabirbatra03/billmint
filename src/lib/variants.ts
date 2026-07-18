// Shared helpers for the flexible variant model. A product has 0..N options
// (Size, Color, Weight, …); each ProductVariant is one combination, may carry a
// per-variant price override, and has a denormalized display `label`.
import type { Product, ProductVariant } from '@/types/db';

type PriceProduct = Pick<Product, 'sell_paise' | 'cost_paise'>;
type PriceVariant = Pick<ProductVariant, 'sell_paise' | 'cost_paise'>;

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
