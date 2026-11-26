import { db } from './client';
import { products, productVariants, customers, user } from './schema';
import { nanoid } from '@/lib/nanoid';
import { eq } from 'drizzle-orm';

async function seed() {
  const ownerId = process.env.SEED_OWNER_ID ?? process.argv[2];
  if (!ownerId) {
    console.log('Sign up first, then run pnpm db:seed <merchant user id> (or set SEED_OWNER_ID).');
    return;
  }
  const owner = await db.query.user.findFirst({ where: eq(user.id, ownerId) });
  if (!owner) throw new Error('Merchant user not found.');

  const existingProduct = await db.query.products.findFirst({ where: eq(products.ownerId, ownerId) });
  if (existingProduct) {
    console.log('Merchant already has products.');
    return;
  }

  const productData = [
    {
      name: 'Banarasi Silk Kurti',
      sku: 'ZFH-KUR-001',
      category: 'Kurtis',
      costPrice: 1200,
      sellingPrice: 2499,
      stockQty: 8,
      sizes: ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
      imageEmoji: '👗',
    },
    {
      name: 'Cotton Printed Kurti',
      sku: 'ZFH-KUR-002',
      category: 'Kurtis',
      costPrice: 650,
      sellingPrice: 1299,
      stockQty: 5,
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      imageEmoji: '👚',
    },
    {
      name: 'Banarasi Saree',
      sku: 'ZFH-SAR-001',
      category: 'Sarees',
      costPrice: 3500,
      sellingPrice: 5999,
      stockQty: 24,
      sizes: ['Free Size'],
      imageEmoji: '🥻',
    },
    {
      name: 'Chanderi Dupatta',
      sku: 'ZFH-DUP-001',
      category: 'Dupattas',
      costPrice: 450,
      sellingPrice: 899,
      stockQty: 32,
      sizes: ['Free Size'],
      imageEmoji: '🧣',
    },
    {
      name: 'Kurta Pyjama Set',
      sku: 'ZFH-SET-001',
      category: 'Sets',
      costPrice: 1800,
      sellingPrice: 3299,
      stockQty: 15,
      sizes: ['M', 'L', 'XL', 'XXL'],
      imageEmoji: '🧥',
    },
    {
      name: 'Linen Casual Shirt',
      sku: 'ZFH-SHI-001',
      category: 'Shirts',
      costPrice: 950,
      sellingPrice: 1899,
      stockQty: 12,
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      imageEmoji: '👔',
    },
  ];

  for (const p of productData) {
    const productId = nanoid();
    await db.insert(products).values({
      id: productId,
      ownerId,
      name: p.name,
      sku: p.sku,
      description: p.category,
      metadata: { imageEmoji: p.imageEmoji, category: p.category },
    });

    if (p.sizes.length > 0) {
      const variants = p.sizes.map((size) => ({
        id: nanoid(),
        productId,
        name: size,
        sku: `${p.sku}-${size}`,
        price: p.sellingPrice,
        cost: p.costPrice,
        metadata: { size, stockQty: Math.floor(p.stockQty / p.sizes.length) },
      }));
      await db.insert(productVariants).values(variants);
    }
  }

  const customerData = [
    { name: 'Priya Sharma', phone: '9876543210' },
    { name: 'Anita Verma', phone: '9876543211' },
    { name: 'Rohit Patel', phone: '9876543212' },
    { name: 'Sneha Rao', phone: '9876543213' },
  ];

  for (const c of customerData) {
    await db.insert(customers).values({
      id: nanoid(),
      ownerId,
      name: c.name,
      phone: c.phone,
    });
  }

  console.log('Seeded database successfully.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
