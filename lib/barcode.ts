import type { CatalogProduct } from '@/lib/merchant-data';

export function matchBarcode(products: CatalogProduct[], value: string) {
  const code = value.trim();
  if (!code) return;

  const product = products.find((entry) => entry.sku === code);
  if (product) return { product, variant: undefined };

  for (const entry of products) {
    const variant = entry.variants.find((candidate) => candidate.sku === code);
    if (variant) return { product: entry, variant };
  }
}
