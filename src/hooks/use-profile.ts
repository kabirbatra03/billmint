import { useAuth } from '@/providers/auth-provider';

export type Profile = {
  id: string;
  shop_name: string;
  owner_name: string;
  phone: string | null;
  business_type: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * The signed-in vendor's profile. Backed by the Better Auth session user (the
 * shop_name / owner_name / phone additionalFields), so there's no extra fetch.
 * Shape mirrors React Query ({ data }) for drop-in use by the screens.
 */
export function useProfile() {
  const { user, initializing } = useAuth();

  const data: Profile | undefined = user
    ? {
        id: user.id,
        shop_name: user.shop_name ?? '',
        owner_name: user.owner_name ?? '',
        phone: user.phone ?? null,
        business_type: (user.business_type as string | undefined) ?? null,
        created_at: (user.createdAt as unknown as string) ?? '',
        updated_at: (user.updatedAt as unknown as string) ?? '',
      }
    : undefined;

  return { data, isLoading: initializing, isPending: initializing };
}
