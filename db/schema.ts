import { sql, relations } from 'drizzle-orm';
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const authNow = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow)
    .$onUpdate(() => new Date()),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().$onUpdate(() => new Date()),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (table) => [index('session_user_id_idx').on(table.userId)]);

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().$onUpdate(() => new Date()),
}, (table) => [index('account_user_id_idx').on(table.userId)]);

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow)
    .$onUpdate(() => new Date()),
}, (table) => [index('verification_identifier_idx').on(table.identifier)]);

export const shops = sqliteTable('shops', {
  id: text('id').primaryKey(),
  ownerUserId: text('owner_user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow)
    .$onUpdate(() => new Date()),
}, (table) => [uniqueIndex('shops_owner_user_id_idx').on(table.ownerUserId)]);

export const shopMembers = sqliteTable('shop_members', {
  id: text('id').primaryKey(),
  shopId: text('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['owner', 'staff'] }).notNull(),
  canBill: integer('can_bill', { mode: 'boolean' }).notNull().default(false),
  canInventory: integer('can_inventory', { mode: 'boolean' }).notNull().default(false),
  status: text('status', { enum: ['active', 'revoked'] }).notNull().default('active'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow)
    .$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex('shop_members_user_id_idx').on(table.userId),
  index('shop_members_shop_status_idx').on(table.shopId, table.status),
]);

export const shopInvites = sqliteTable('shop_invites', {
  id: text('id').primaryKey(),
  shopId: text('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  canBill: integer('can_bill', { mode: 'boolean' }).notNull().default(true),
  canInventory: integer('can_inventory', { mode: 'boolean' }).notNull().default(false),
  createdByUserId: text('created_by_user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  usedByUserId: text('used_by_user_id').references(() => user.id, { onDelete: 'set null' }),
  usedAt: integer('used_at', { mode: 'timestamp_ms' }),
  revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
}, (table) => [
  uniqueIndex('shop_invites_active_code_idx')
    .on(table.code)
    .where(sql`${table.usedAt} is null and ${table.revokedAt} is null`),
  index('shop_invites_shop_idx').on(table.shopId),
]);

export const shopJoinAttempts = sqliteTable('shop_join_attempts', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  attemptedAt: integer('attempted_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
}, (table) => [
  index('shop_join_attempts_user_time_idx').on(table.userId, table.attemptedAt),
]);

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull().default(''),
  name: text('name').notNull(),
  description: text('description'),
  sku: text('sku').notNull(),
  // Flexible metadata stored as serialized JSON (use JSONB on Postgres)
  metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>().default({}),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
}, (table) => [uniqueIndex('products_owner_sku_idx').on(table.ownerId, table.sku)]);

export const productPhotos = sqliteTable('product_photos', {
  productId: text('product_id').primaryKey()
    .references(() => products.id, { onDelete: 'cascade' }),
  jpeg: text('jpeg').notNull(),
  fingerprint: text('fingerprint').notNull(),
});

export const productVariants = sqliteTable('product_variants', {
  id: text('id').primaryKey(),
  productId: text('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sku: text('sku').notNull(),
  price: real('price').notNull().default(0),
  cost: real('cost').default(0),
  metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>().default({}),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
}, (table) => [uniqueIndex('product_variants_product_sku_idx').on(table.productId, table.sku)]);

export const customers = sqliteTable('customers', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(), // BetterAuth user id
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  address: text('address', { mode: 'json' }).$type<Record<string, string>>().default({}),
  notes: text('notes'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
}, (table) => [index('customers_owner_idx').on(table.ownerId)]);

export const shopTaxProfiles = sqliteTable('shop_tax_profiles', {
  ownerId: text('owner_id').primaryKey().notNull().references(() => user.id, { onDelete: 'cascade' }),
  gstin: text('gstin').notNull(),
  stateCode: text('state_code').notNull(),
});

export const shopPaymentProfiles = sqliteTable('shop_payment_profiles', {
  ownerId: text('owner_id').primaryKey().notNull().references(() => user.id, { onDelete: 'cascade' }),
  upiId: text('upi_id').notNull(),
});

export const invoices = sqliteTable('invoices', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(), // BetterAuth user id
  customerId: text('customer_id')
    .references(() => customers.id, { onDelete: 'restrict' }),
  invoiceNumber: text('invoice_number').notNull(),
  status: text('status', { enum: ['draft', 'unsent', 'sent', 'paid', 'overdue', 'cancelled'] })
    .notNull()
    .default('draft'),
  issueDate: integer('issue_date', { mode: 'timestamp' }).notNull(),
  dueDate: integer('due_date', { mode: 'timestamp' }).notNull(),
  subtotal: real('subtotal').notNull().default(0),
  taxRate: real('tax_rate').notNull().default(0),
  taxAmount: real('tax_amount').notNull().default(0),
  shopGstin: text('shop_gstin'),
  shopStateCode: text('shop_state_code'),
  placeOfSupply: text('place_of_supply'),
  total: real('total').notNull().default(0),
  paidAmount: real('paid_amount').notNull().default(0),
  balanceDue: real('balance_due').notNull().default(0),
  notes: text('notes'),
  metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>().default({}),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
}, (table) => [
  uniqueIndex('invoices_owner_number_idx').on(table.ownerId, table.invoiceNumber),
  index('invoices_udhaar_idx').on(table.ownerId, table.customerId).where(sql`${table.balanceDue} > 0`),
]);

export const udhaarRepayments = sqliteTable('udhaar_repayments', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  customerId: text('customer_id').notNull().references(() => customers.id, { onDelete: 'restrict' }),
  amount: real('amount').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull().default(authNow),
}, (table) => [index('udhaar_repayments_owner_customer_idx').on(table.ownerId, table.customerId)]);

export const invoiceItems = sqliteTable('invoice_items', {
  id: text('id').primaryKey(),
  invoiceId: text('invoice_id')
    .notNull()
    .references(() => invoices.id, { onDelete: 'cascade' }),
  productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
  productVariantId: text('product_variant_id').references(() => productVariants.id, {
    onDelete: 'set null',
  }),
  description: text('description').notNull(),
  quantity: real('quantity').notNull().default(1),
  unitPrice: real('unit_price').notNull().default(0),
  total: real('total').notNull().default(0),
  metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>().default({}),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const stockTransactions = sqliteTable('stock_transactions', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(), // BetterAuth user id
  productVariantId: text('product_variant_id')
    .notNull()
    .references(() => productVariants.id, { onDelete: 'cascade' }),
  type: text('type', { enum: ['in', 'out', 'adjustment'] }).notNull(),
  quantity: real('quantity').notNull(),
  reason: text('reason'),
  referenceId: text('reference_id'), // e.g. invoice id
  metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>().default({}),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const marketplaceConnections = sqliteTable('marketplace_connections', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  marketplace: text('marketplace', { enum: ['amazon', 'myntra'] }).notNull(),
  mode: text('mode', { enum: ['csv', 'api'] }).notNull().default('csv'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  sellerId: text('seller_id'),
  marketplaceRegionId: text('marketplace_region_id'),
  apiEndpoint: text('api_endpoint'),
  credentials: text('credentials', { mode: 'json' }).$type<Record<string, string>>().default({}),
  lastSyncedAt: integer('last_synced_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
}, (table) => [
  uniqueIndex('marketplace_connections_owner_marketplace_idx').on(table.ownerId, table.marketplace),
]);

export const marketplaceSkuMappings = sqliteTable('marketplace_sku_mappings', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  marketplace: text('marketplace', { enum: ['amazon', 'myntra'] }).notNull(),
  productVariantId: text('product_variant_id').notNull().references(() => productVariants.id, { onDelete: 'cascade' }),
  externalSku: text('external_sku').notNull(),
  externalProductId: text('external_product_id'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
}, (table) => [
  uniqueIndex('marketplace_sku_mappings_owner_mkt_variant_idx').on(table.ownerId, table.marketplace, table.productVariantId),
  uniqueIndex('marketplace_sku_mappings_owner_mkt_sku_idx').on(table.ownerId, table.marketplace, table.externalSku),
  index('marketplace_sku_mappings_variant_idx').on(table.ownerId, table.productVariantId),
]);

export const marketplaceSyncJobs = sqliteTable('marketplace_sync_jobs', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  marketplace: text('marketplace', { enum: ['amazon', 'myntra'] }).notNull(),
  productVariantId: text('product_variant_id').notNull().references(() => productVariants.id, { onDelete: 'cascade' }),
  externalSku: text('external_sku').notNull(),
  externalProductId: text('external_product_id'),
  targetQuantity: integer('target_quantity').notNull(),
  syncedQuantity: integer('synced_quantity'),
  status: text('status', { enum: ['pending', 'synced', 'failed'] }).notNull().default('pending'),
  triggerSource: text('trigger_source').notNull().default('stock_edit'),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  lastAttemptAt: integer('last_attempt_at', { mode: 'timestamp_ms' }),
  lastSyncedAt: integer('last_synced_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(authNow),
}, (table) => [
  uniqueIndex('marketplace_sync_jobs_owner_mkt_variant_idx').on(table.ownerId, table.marketplace, table.productVariantId),
  index('marketplace_sync_jobs_owner_status_idx').on(table.ownerId, table.status),
]);

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductVariant = typeof productVariants.$inferSelect;
export type NewProductVariant = typeof productVariants.$inferInsert;
export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;
export type Invoice = typeof invoices.$inferSelect;
export type NewInvoice = typeof invoices.$inferInsert;
export type InvoiceItem = typeof invoiceItems.$inferSelect;
export type NewInvoiceItem = typeof invoiceItems.$inferInsert;
export type StockTransaction = typeof stockTransactions.$inferSelect;
export type NewStockTransaction = typeof stockTransactions.$inferInsert;
export type Shop = typeof shops.$inferSelect;
export type ShopMember = typeof shopMembers.$inferSelect;
export type ShopInvite = typeof shopInvites.$inferSelect;
export type MarketplaceConnection = typeof marketplaceConnections.$inferSelect;
export type MarketplaceSkuMapping = typeof marketplaceSkuMappings.$inferSelect;
export type MarketplaceSyncJob = typeof marketplaceSyncJobs.$inferSelect;

export const productsRelations = relations(products, ({ many }) => ({
  variants: many(productVariants),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  invoices: many(invoices),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  customer: one(customers, { fields: [invoices.customerId], references: [customers.id] }),
  items: many(invoiceItems),
}));

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, { fields: [invoiceItems.invoiceId], references: [invoices.id] }),
  product: one(products, { fields: [invoiceItems.productId], references: [products.id] }),
  variant: one(productVariants, {
    fields: [invoiceItems.productVariantId],
    references: [productVariants.id],
  }),
}));
