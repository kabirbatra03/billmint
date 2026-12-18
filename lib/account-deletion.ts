import { eq, inArray } from 'drizzle-orm';
import {
  chunk,
  MAX_BOUND_PARAMETERS,
  runBatch,
  type Database,
  type Statement,
} from '@/db/database';
import {
  account,
  customers,
  invoiceItems,
  invoices,
  marketplaceConnections,
  marketplaceSkuMappings,
  marketplaceSyncJobs,
  productPhotos,
  products,
  productVariants,
  session,
  shopInvites,
  shopJoinAttempts,
  shopMembers,
  shopPaymentProfiles,
  shops,
  shopTaxProfiles,
  stockTransactions,
  udhaarRepayments,
  user,
  verification,
} from '@/db/schema';
import type { SessionUser } from '@/lib/session-server';

export const DELETE_ACCOUNT_CONFIRMATION = 'DELETE';

export type AccountDeletionResult = {
  deleted: true;
  role: 'owner' | 'staff';
  shopDeleted: boolean;
};

export function isDeleteConfirmationValid(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION;
}

export async function deleteAccountForUser(
  database: Database,
  sessionUser: SessionUser,
): Promise<AccountDeletionResult> {
  const [membership, ownedShop] = await Promise.all([
    database
      .select()
      .from(shopMembers)
      .where(eq(shopMembers.userId, sessionUser.id))
      .get(),
    database
      .select()
      .from(shops)
      .where(eq(shops.ownerUserId, sessionUser.id))
      .get(),
  ]);

  const isStaff = membership?.role === 'staff' && !ownedShop;

  if (isStaff) {
    const statements: Statement[] = [
      database.delete(shopMembers).where(eq(shopMembers.userId, sessionUser.id)) as unknown as Statement,
      database.delete(shopJoinAttempts).where(eq(shopJoinAttempts.userId, sessionUser.id)) as unknown as Statement,
      database
        .update(shopInvites)
        .set({ usedByUserId: null })
        .where(eq(shopInvites.usedByUserId, sessionUser.id)) as unknown as Statement,
      database.delete(shopInvites).where(eq(shopInvites.createdByUserId, sessionUser.id)) as unknown as Statement,
      database.delete(session).where(eq(session.userId, sessionUser.id)) as unknown as Statement,
      database.delete(account).where(eq(account.userId, sessionUser.id)) as unknown as Statement,
      database.delete(verification).where(eq(verification.identifier, sessionUser.email)) as unknown as Statement,
      database.delete(user).where(eq(user.id, sessionUser.id)) as unknown as Statement,
    ];
    await runBatch(database, statements);
    return { deleted: true, role: 'staff', shopDeleted: false };
  }

  const shopId = ownedShop?.id ?? membership?.shopId ?? sessionUser.id;

  const [invoiceRows, productRows] = await Promise.all([
    database.select({ id: invoices.id }).from(invoices).where(eq(invoices.ownerId, shopId)).all(),
    database.select({ id: products.id }).from(products).where(eq(products.ownerId, shopId)).all(),
  ]);

  const invoiceIds = invoiceRows.map((row) => row.id);
  const productIds = productRows.map((row) => row.id);

  const variantIds: string[] = [];
  for (const part of chunk(productIds, MAX_BOUND_PARAMETERS)) {
    const rows = await database
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(inArray(productVariants.productId, part))
      .all();
    for (const row of rows) variantIds.push(row.id);
  }

  const statements: Statement[] = [];

  // 1. Invoice items (child of invoices)
  for (const part of chunk(invoiceIds, MAX_BOUND_PARAMETERS)) {
    statements.push(
      database.delete(invoiceItems).where(inArray(invoiceItems.invoiceId, part)) as unknown as Statement,
    );
  }

  // 2. Marketplace sync jobs, SKU mappings, connections
  statements.push(
    database.delete(marketplaceSyncJobs).where(eq(marketplaceSyncJobs.ownerId, shopId)) as unknown as Statement,
    database.delete(marketplaceSkuMappings).where(eq(marketplaceSkuMappings.ownerId, shopId)) as unknown as Statement,
    database.delete(marketplaceConnections).where(eq(marketplaceConnections.ownerId, shopId)) as unknown as Statement,
  );

  // 3. Stock transactions (references productVariants)
  statements.push(
    database.delete(stockTransactions).where(eq(stockTransactions.ownerId, shopId)) as unknown as Statement,
  );
  for (const part of chunk(variantIds, MAX_BOUND_PARAMETERS)) {
    statements.push(
      database
        .delete(stockTransactions)
        .where(inArray(stockTransactions.productVariantId, part)) as unknown as Statement,
    );
  }

  // 4. Udhaar repayments & invoices (both reference customers with ON DELETE RESTRICT)
  statements.push(
    database.delete(udhaarRepayments).where(eq(udhaarRepayments.ownerId, shopId)) as unknown as Statement,
    database.delete(invoices).where(eq(invoices.ownerId, shopId)) as unknown as Statement,
  );

  // 5. Customers (safe after udhaarRepayments and invoices are removed)
  statements.push(
    database.delete(customers).where(eq(customers.ownerId, shopId)) as unknown as Statement,
  );

  // 6. Product photos, variants, products
  for (const part of chunk(productIds, MAX_BOUND_PARAMETERS)) {
    statements.push(
      database.delete(productPhotos).where(inArray(productPhotos.productId, part)) as unknown as Statement,
      database.delete(productVariants).where(inArray(productVariants.productId, part)) as unknown as Statement,
    );
  }
  statements.push(
    database.delete(products).where(eq(products.ownerId, shopId)) as unknown as Statement,
  );

  // 7. Shop profiles, invites, memberships, join attempts, shop
  statements.push(
    database.delete(shopTaxProfiles).where(eq(shopTaxProfiles.ownerId, shopId)) as unknown as Statement,
    database.delete(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, shopId)) as unknown as Statement,
    database.delete(shopInvites).where(eq(shopInvites.shopId, shopId)) as unknown as Statement,
    database.delete(shopInvites).where(eq(shopInvites.createdByUserId, sessionUser.id)) as unknown as Statement,
    database
      .update(shopInvites)
      .set({ usedByUserId: null })
      .where(eq(shopInvites.usedByUserId, sessionUser.id)) as unknown as Statement,
    database.delete(shopMembers).where(eq(shopMembers.shopId, shopId)) as unknown as Statement,
    database.delete(shopMembers).where(eq(shopMembers.userId, sessionUser.id)) as unknown as Statement,
    database.delete(shopJoinAttempts).where(eq(shopJoinAttempts.userId, sessionUser.id)) as unknown as Statement,
    database.delete(shops).where(eq(shops.id, shopId)) as unknown as Statement,
    database.delete(shops).where(eq(shops.ownerUserId, sessionUser.id)) as unknown as Statement,
  );

  // 8. Owner auth sessions, accounts, verifications, and user
  statements.push(
    database.delete(session).where(eq(session.userId, sessionUser.id)) as unknown as Statement,
    database.delete(account).where(eq(account.userId, sessionUser.id)) as unknown as Statement,
    database.delete(verification).where(eq(verification.identifier, sessionUser.email)) as unknown as Statement,
    database.delete(user).where(eq(user.id, sessionUser.id)) as unknown as Statement,
  );

  await runBatch(database, statements);
  return { deleted: true, role: 'owner', shopDeleted: true };
}
