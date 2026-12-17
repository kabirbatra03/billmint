import { and, eq, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { runBatch } from '@/db/database';
import {
  customers,
  invoices,
  marketplaceConnections,
  products,
  shopMembers,
  shopPaymentProfiles,
  shops,
  shopTaxProfiles,
  stockTransactions,
  type Shop,
  type ShopMember,
} from '@/db/schema';
import { auth } from '@/lib/auth-server';
import {
  hasShopPermission,
  permissionsForMembership,
  type ShopContext,
  type ShopPermission,
  type ShopPermissions,
} from '@/lib/shop-access';

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export type ShopAccess = {
  user: SessionUser;
  shop: Shop;
  member: ShopMember;
  permissions: ShopPermissions;
  shopId: string;
};

export async function requireUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return Response.json({ error: 'Sign in required.' }, { status: 401 });
  const expectedOwner = request.headers.get('X-BillMint-Owner');
  if (expectedOwner && expectedOwner !== session.user.id) {
    return Response.json({ error: 'Sign back in to the shop that saved this bill.' }, { status: 403 });
  }
  return session.user;
}

export async function findMembership(userId: string) {
  return db
    .select({ member: shopMembers, shop: shops })
    .from(shopMembers)
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .where(eq(shopMembers.userId, userId))
    .get();
}

export async function ensureShopMembership(user: SessionUser): Promise<{ shop: Shop; member: ShopMember }> {
  const existing = await findMembership(user.id);
  if (existing) return existing;

  const now = new Date();
  const shopName = user.name?.trim() || 'My Shop';
  await runBatch(db, [
    db
      .insert(shops)
      .values({
        id: user.id,
        ownerUserId: user.id,
        name: shopName,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing(),
    db
      .insert(shopMembers)
      .values({
        id: `owner_${user.id}`,
        shopId: user.id,
        userId: user.id,
        role: 'owner',
        canBill: true,
        canInventory: true,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing(),
  ]);

  const created = await findMembership(user.id);
  if (!created) {
    throw new Error('Could not initialize shop membership.');
  }
  return created;
}

export async function isShopEmpty(shopId: string, ownerUserId: string): Promise<boolean> {
  const [
    productRows,
    customerRows,
    invoiceRows,
    stockRows,
    marketplaceRows,
    taxRows,
    paymentRows,
    otherMembers,
  ] = await db.batch([
    db.select({ id: products.id }).from(products).where(eq(products.ownerId, shopId)).limit(1),
    db.select({ id: customers.id }).from(customers).where(eq(customers.ownerId, shopId)).limit(1),
    db.select({ id: invoices.id }).from(invoices).where(eq(invoices.ownerId, shopId)).limit(1),
    db.select({ id: stockTransactions.id }).from(stockTransactions).where(eq(stockTransactions.ownerId, shopId)).limit(1),
    db.select({ id: marketplaceConnections.id }).from(marketplaceConnections).where(eq(marketplaceConnections.ownerId, shopId)).limit(1),
    db.select({ ownerId: shopTaxProfiles.ownerId }).from(shopTaxProfiles).where(eq(shopTaxProfiles.ownerId, shopId)).limit(1),
    db.select({ ownerId: shopPaymentProfiles.ownerId }).from(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, shopId)).limit(1),
    db
      .select({ id: shopMembers.id })
      .from(shopMembers)
      .where(and(eq(shopMembers.shopId, shopId), ne(shopMembers.userId, ownerUserId), eq(shopMembers.status, 'active')))
      .limit(1),
  ]);

  return (
    productRows.length === 0 &&
    customerRows.length === 0 &&
    invoiceRows.length === 0 &&
    stockRows.length === 0 &&
    marketplaceRows.length === 0 &&
    taxRows.length === 0 &&
    paymentRows.length === 0 &&
    otherMembers.length === 0
  );
}

export async function getShopContextForUser(user: SessionUser): Promise<ShopContext> {
  const { shop, member } = await ensureShopMembership(user);
  const permissions = permissionsForMembership(
    member.role,
    member.canBill,
    member.canInventory,
    member.status,
  );
  const canJoinShop =
    member.status === 'revoked'
      ? true
      : member.role === 'owner'
        ? await isShopEmpty(shop.id, user.id)
        : false;

  return {
    shopId: shop.id,
    shopName: shop.name,
    role: member.role,
    status: member.status,
    permissions,
    canJoinShop,
  };
}

function permissionErrorMessage(permission: ShopPermission): string {
  switch (permission) {
    case 'owner':
      return 'Only the shop owner can perform this action.';
    case 'billing':
      return 'Your account does not have billing permission.';
    case 'inventory':
      return 'Your account does not have inventory permission.';
    case 'billing_or_inventory':
      return 'Your account does not have permission to view this shop.';
    case 'member':
      return 'Shop membership is required.';
  }
}

export async function requireShopAccess(
  request: Request,
  permission: ShopPermission = 'member',
): Promise<ShopAccess | Response> {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const { shop, member } = await ensureShopMembership(user);
  if (member.status !== 'active') {
    return Response.json(
      {
        error: 'Your access to this shop has been removed. Ask the shop owner for a new join code.',
        code: 'MEMBERSHIP_REVOKED',
      },
      { status: 403 },
    );
  }

  const permissions = permissionsForMembership(
    member.role,
    member.canBill,
    member.canInventory,
    member.status,
  );
  if (!hasShopPermission(permissions, permission)) {
    return Response.json(
      { error: permissionErrorMessage(permission), code: 'FORBIDDEN' },
      { status: 403 },
    );
  }

  return {
    user,
    shop,
    member,
    permissions,
    shopId: shop.id,
  };
}
