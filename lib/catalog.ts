import { categories } from '@/constants/catalog';
import type { CatalogProduct, VariantData } from '@/lib/merchant-data';
import type { Translator } from '@/lib/i18n';
import type { CartItem, NewCartItem } from '@/store/cartStore';
import { productGstRate } from '@/lib/money';

export function variantStock(variant: VariantData) {
  const qty = variant.metadata?.stockQty;
  return typeof qty === 'number' ? qty : 0;
}

export function variantCartQuantity(items: CartItem[], variant: VariantData) {
  return items.reduce((sum, item) => item.productVariantId === variant.id ? sum + item.quantity : sum, 0);
}

export function catalogSummary(product: CatalogProduct) {
  const category = product.metadata?.category;
  const image = product.metadata?.imageEmoji;
  const stockQty = product.variants.reduce((sum, variant) => sum + variantStock(variant), 0);
  const reorder = product.metadata?.reorder;
  return {
    ...product,
    category: typeof category === 'string' ? category : product.description ?? 'Other',
    imageEmoji: typeof image === 'string' ? image : '📦',
    sizes: product.variants.map((variant) => variant.name),
    costPrice: product.variants[0]?.cost ?? 0,
    sellingPrice: product.variants[0]?.price ?? 0,
    stockQty,
    stockValue: product.variants.reduce((sum, variant) => sum + (variant.cost ?? 0) * variantStock(variant), 0),
    lowStock: stockQty <= (typeof reorder === 'number' ? reorder : 10),
  };
}

export function stockCategoryLabel(category: string, t: Translator) {
  const builtIn = categories.find((option) => option === category);
  return builtIn ? t(builtIn) : category;
}

export function matchesStockSearch(product: Pick<ReturnType<typeof catalogSummary>, 'name' | 'sku' | 'category'>, search: string, t: Translator) {
  const query = search.trim().toLowerCase();
  const { name, sku, category } = product;
  return !query || [name, sku, category, stockCategoryLabel(category, t)]
    .some((value) => value.toLowerCase().includes(query));
}

export function cartLine(product: ReturnType<typeof catalogSummary>, variant: VariantData, quantity: number): NewCartItem {
  return {
    productId: product.id,
    productVariantId: variant.id,
    name: product.name,
    description: `${product.category} · ${product.sku}`,
    size: variant.name === 'Default' ? undefined : variant.name,
    quantity,
    unitPrice: variant.price,
    taxRate: productGstRate(product.metadata?.gstRate),
    image: product.imageEmoji,
  };
}

export function photoMatchCartLine(
  product: CatalogProduct,
  variant: VariantData,
  items: CartItem[],
  cachedVariant?: VariantData,
) {
  const available = Math.min(variantStock(variant), cachedVariant ? variantStock(cachedVariant) : Infinity);
  return available > variantCartQuantity(items, variant) ? cartLine(catalogSummary(product), variant, 1) : null;
}
