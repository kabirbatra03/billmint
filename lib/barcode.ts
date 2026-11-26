import type { CatalogProduct } from '@/lib/merchant-data';

export function barcodeMatches(products: CatalogProduct[], value: string) {
  const code = value.trim();
  if (!code) return [];

  return products.flatMap((product) => {
    const variant = product.variants.find((entry) => entry.sku === code);
    return product.sku === code || variant ? [{ product, variant }] : [];
  });
}
