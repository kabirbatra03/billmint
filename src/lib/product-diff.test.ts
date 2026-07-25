import { diffProduct, type ProductDraft } from './product-diff';
import type { Product } from '@/types/db';

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1',
  user_id: 'u1',
  name: 'Floral Kurti',
  code: null,
  category: 'Kurtis',
  options: [{ name: 'Size', values: ['S', 'M'] }],
  qty: 7,
  unit: 'pcs',
  cost_paise: 100000,
  sell_paise: 175000,
  low_stock_threshold: 5,
  gst_rate: 5,
  created_at: '',
  updated_at: '',
  image_uri: null,
  sizes: [],
  colors: [],
  variants: [
    { id: 'v1', product_id: 'p1', attributes: { Size: 'S' }, label: 'S', qty: 3, sell_paise: null, cost_paise: null },
    { id: 'v2', product_id: 'p1', attributes: { Size: 'M' }, label: 'M', qty: 4, sell_paise: 190000, cost_paise: null },
  ],
  ...over,
});

const draft = (over: Partial<ProductDraft> = {}): ProductDraft => ({
  name: 'Floral Kurti',
  category: 'Kurtis',
  options: [{ name: 'Size', values: ['S', 'M'] }],
  unit: 'pcs',
  cost_paise: 100000,
  sell_paise: 175000,
  low_stock_threshold: 5,
  gst_rate: 5,
  variants: [
    { attributes: { Size: 'S' }, label: 'S', qty: 3, sell_paise: null },
    { attributes: { Size: 'M' }, label: 'M', qty: 4, sell_paise: 190000 },
  ],
  ...over,
});

const labels = (changes: { label: string }[]) => changes.map((c) => c.label);

describe('diffProduct', () => {
  it('reports nothing when the form matches what is stored', () => {
    expect(diffProduct(product(), draft())).toEqual([]);
  });

  it('reports renamed, re-priced and re-thresholded fields', () => {
    const changes = diffProduct(
      product(),
      draft({ name: 'Floral Kurti Set', sell_paise: 180000, low_stock_threshold: 8 }),
    );
    expect(changes).toEqual([
      { label: 'Name', from: 'Floral Kurti', to: 'Floral Kurti Set' },
      { label: 'Selling price', from: '₹1,750', to: '₹1,800' },
      { label: 'Low stock below', from: '5', to: '8' },
    ]);
  });

  it('reports a cleared category as an em dash', () => {
    expect(diffProduct(product(), draft({ category: null }))).toEqual([
      { label: 'Category', from: 'Kurtis', to: '—' },
    ]);
  });

  it('reports added, dropped and re-stocked variants', () => {
    const changes = diffProduct(
      product(),
      draft({
        options: [{ name: 'Size', values: ['S', 'Free Size'] }],
        variants: [
          { attributes: { Size: 'S' }, label: 'S', qty: 9, sell_paise: null },
          { attributes: { Size: 'Free Size' }, label: 'Free Size', qty: 2, sell_paise: null },
        ],
      }),
    );
    expect(labels(changes)).toEqual(['Size', 'Stock · S', 'Stock · M', 'Stock · Free Size']);
    expect(changes).toContainEqual({ label: 'Stock · M', from: '4', to: 'Removed' });
    expect(changes).toContainEqual({ label: 'Stock · Free Size', from: '—', to: '2' });
  });

  it('reports a moved item price once, not under every inheriting variant', () => {
    const changes = diffProduct(product(), draft({ sell_paise: 180000 }));
    expect(labels(changes)).toEqual(['Selling price']);
  });

  it('reports a variant price override switching to the item price', () => {
    const changes = diffProduct(
      product(),
      draft({
        variants: [
          { attributes: { Size: 'S' }, label: 'S', qty: 3, sell_paise: null },
          { attributes: { Size: 'M' }, label: 'M', qty: 4, sell_paise: null },
        ],
      }),
    );
    expect(changes).toEqual([{ label: 'Price · M', from: '₹1,900', to: 'Same as item price' }]);
  });

  it('reports a changed GST rate', () => {
    expect(diffProduct(product(), draft({ gst_rate: 12 }))).toEqual([
      { label: 'GST rate', from: '5%', to: '12%' },
    ]);
  });

  it('reports a newly picked photo', () => {
    expect(diffProduct(product(), draft({ image: 'base64' }))).toEqual([
      { label: 'Photo', from: '—', to: 'New photo' },
    ]);
  });
});
