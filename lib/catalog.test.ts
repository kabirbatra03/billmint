import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesStockSearch, stockCategoryLabel } from './catalog';
import { translate, type Translator } from './i18n';

test('stock search matches the displayed and stored category labels', () => {
  const t: Translator = (message) => translate('ta', message);
  const product = { name: 'Cotton weave', sku: 'CW-001', category: 'Sarees' };
  const label = stockCategoryLabel(product.category, t);

  assert.notEqual(label, product.category);
  assert.equal(matchesStockSearch(product, label, t), true);
  assert.equal(matchesStockSearch(product, ' SAREES ', t), true);
  assert.equal(matchesStockSearch(product, 'cw-001', t), true);
  assert.equal(matchesStockSearch(product, 'cotton', t), true);
  assert.equal(matchesStockSearch(product, stockCategoryLabel('Shirts', t), t), false);
  assert.equal(stockCategoryLabel('Summer collection', t), 'Summer collection');
});
