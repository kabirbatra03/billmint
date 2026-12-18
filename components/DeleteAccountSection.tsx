import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  DELETE_ACCOUNT_CONFIRMATION,
  isDeleteConfirmationValid,
  type AccountDeletionResult,
} from '@/lib/account-deletion';
import { api } from '@/lib/api';
import { signOut, useSession } from '@/lib/auth';
import { useBillingSession } from '@/lib/billing-session';
import { allowBillingSignOut, cacheBillingSession, clearBillingCache } from '@/lib/offline-billing';
import { useCartStore } from '@/store/cartStore';

export function DeleteAccountSection() {
  const { t } = useLanguage();
  const { owner, online, shop } = useBillingSession();
  const { refetch } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();

  const isStaff = shop?.role === 'staff';
  const canSubmit = isDeleteConfirmationValid(confirmText) && !deleting;

  async function handleDelete() {
    if (!canSubmit) return;
    setDeleting(true);
    setError(undefined);
    try {
      const requestDelete = () =>
        api<AccountDeletionResult>('/api/account/delete', {
          method: 'POST',
          body: JSON.stringify({ confirmation: confirmText.trim() }),
          headers: owner ? { 'X-BillMint-Owner': owner } : undefined,
        });

      if (isStaff && shop?.status !== 'revoked' && owner) {
        await allowBillingSignOut(owner, requestDelete);
      } else {
        await requestDelete();
        cacheBillingSession(null);
      }
      if (owner) {
        await clearBillingCache(owner).catch(() => undefined);
      }
      useCartStore.getState().clearCart();
      await signOut().catch(() => undefined);
      await refetch().catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not delete your account.'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <View className="bg-card border border-red-200 rounded-2xl p-4 gap-3">
      <Text className="text-base font-semibold text-destructive">{t('Delete Account')}</Text>
      <Text className="text-sm text-muted-foreground leading-5">
        {isStaff
          ? t(
              'Permanently delete your account and remove your access to this shop. The shop and its products, bills, and customer records will stay intact.',
            )
          : t(
              'Permanently delete your account, shop, products, bills, udhaar records, and staff access. This cannot be undone.',
            )}
      </Text>

      {!online ? (
        <Text className="text-sm text-muted-foreground">{t('Reconnect to delete your account.')}</Text>
      ) : confirming ? (
        <View className="gap-3 pt-1">
          <Input
            label={t('Type DELETE to confirm')}
            accessibilityLabel={t('Type DELETE to confirm')}
            placeholder={DELETE_ACCOUNT_CONFIRMATION}
            value={confirmText}
            onChangeText={(value) => {
              setConfirmText(value);
              setError(undefined);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!deleting}
            error={error}
          />
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              disabled={deleting}
              onPress={() => {
                setConfirming(false);
                setConfirmText('');
                setError(undefined);
              }}
              className="flex-1"
            >
              {t('Cancel')}
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              disabled={!canSubmit}
              onPress={handleDelete}
              className="flex-1"
            >
              {deleting ? t('Deleting account...') : t('Permanently Delete Account')}
            </Button>
          </View>
        </View>
      ) : (
        <Button
          variant="outline"
          onPress={() => setConfirming(true)}
          className="border-red-300"
          textClassName="text-destructive"
        >
          {t('Delete Account')}
        </Button>
      )}
    </View>
  );
}
