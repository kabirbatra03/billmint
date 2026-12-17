export type ShopRole = 'owner' | 'staff';

export type ShopMemberStatus = 'active' | 'revoked';

export type ShopPermission =
  | 'member'
  | 'billing'
  | 'inventory'
  | 'billing_or_inventory'
  | 'owner';

export type ShopPermissions = {
  canBill: boolean;
  canInventory: boolean;
  canViewReports: boolean;
  canManageShop: boolean;
  canManageMarketplaces: boolean;
  canDelete: boolean;
};

export type ShopContext = {
  shopId: string;
  shopName: string;
  role: ShopRole;
  status: ShopMemberStatus;
  permissions: ShopPermissions;
  canJoinShop: boolean;
};

export type StaffMemberItem = {
  userId: string;
  name: string;
  email: string;
  role: ShopRole;
  canBill: boolean;
  canInventory: boolean;
  status: ShopMemberStatus;
  createdAt: string;
};

export type ShopInviteItem = {
  id: string;
  code: string;
  canBill: boolean;
  canInventory: boolean;
  expiresAt: string;
  createdAt: string;
};

export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_ACTIVE_INVITES_PER_SHOP = 10;
export const MAX_FAILED_JOIN_ATTEMPTS = 5;
export const JOIN_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export const EMPTY_PERMISSIONS: ShopPermissions = {
  canBill: false,
  canInventory: false,
  canViewReports: false,
  canManageShop: false,
  canManageMarketplaces: false,
  canDelete: false,
};

export function permissionsForMembership(
  role: ShopRole,
  canBill: boolean,
  canInventory: boolean,
  status: ShopMemberStatus = 'active',
): ShopPermissions {
  if (status !== 'active') return { ...EMPTY_PERMISSIONS };
  if (role === 'owner') {
    return {
      canBill: true,
      canInventory: true,
      canViewReports: true,
      canManageShop: true,
      canManageMarketplaces: true,
      canDelete: true,
    };
  }
  return {
    canBill: Boolean(canBill),
    canInventory: Boolean(canInventory),
    canViewReports: false,
    canManageShop: false,
    canManageMarketplaces: false,
    canDelete: false,
  };
}

export function hasShopPermission(
  permissions: ShopPermissions,
  required: ShopPermission,
): boolean {
  switch (required) {
    case 'owner':
      return permissions.canManageShop;
    case 'billing':
      return permissions.canBill;
    case 'inventory':
      return permissions.canInventory;
    case 'billing_or_inventory':
      return permissions.canBill || permissions.canInventory;
    case 'member':
      return true;
  }
}

export function normalizeJoinCode(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\D+/g, '').slice(0, 6);
}

export function isJoinCode(value: string): boolean {
  return /^\d{6}$/.test(value);
}

export function formatJoinCode(code: string): string {
  const clean = normalizeJoinCode(code);
  return clean.length === 6 ? `${clean.slice(0, 3)} ${clean.slice(3)}` : clean;
}

export function generateJoinCode(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const num = 100000 + (bytes[0] % 900000);
  return String(num);
}

export function redactProductCosts<
  V extends { cost: number | null },
  P extends { metadata: Record<string, unknown> | null; variants?: V[] },
>(product: P, permissions: ShopPermissions): P {
  if (permissions.canViewReports || permissions.canInventory) return product;
  const nextMeta = product.metadata && 'costPrice' in product.metadata
    ? { ...product.metadata, costPrice: 0 }
    : product.metadata;
  return {
    ...product,
    metadata: nextMeta,
    ...(product.variants ? { variants: product.variants.map((v) => ({ ...v, cost: 0 })) } : {}),
  };
}

let pendingJoinCode: string | null = null;

export function setPendingJoinCode(code: string | null) {
  const clean = normalizeJoinCode(code);
  pendingJoinCode = isJoinCode(clean) ? clean : null;
}

export function consumePendingJoinCode(): string | null {
  const code = pendingJoinCode;
  pendingJoinCode = null;
  return code;
}
