import { Pressable, Text, View } from 'react-native';
import { useBillingSession } from '@/lib/billing-session';
import { refreshBillingResource, syncBilling, useBillingSnapshot } from '@/lib/offline-billing';
import { useLanguage } from '@/components/providers/LanguageProvider';

export function OfflineBillingBanner() {
  const { t } = useLanguage();
  const { owner, online } = useBillingSession();
  const { data, syncError, storageError, unreachable } = useBillingSnapshot(owner);
  const pending = data.pending.length;
  const rejection = data.pending.find(({ invoice }) => invoice.pendingSyncError)?.invoice;
  const issue = syncError ?? (rejection && `${rejection.invoiceNumber}: ${rejection.pendingSyncError}`);
  const offline = !online || unreachable;
  if (!owner || (!offline && !pending && !storageError)) return null;

  return (
    <View className="bg-amber-100 px-4">
      <View className="py-2">
        {(offline || pending > 0) && (
          <Text accessibilityLiveRegion="polite" className="font-semibold text-amber-950">
            {offline && `${t('You\'re offline')} · `}
            {pending === 1 ? t('1 bill not synced') : t('{count} bills not synced', { count: pending })}
          </Text>
        )}
        {storageError && <Text className="text-amber-950">{storageError}</Text>}
        {!offline && pending > 0 && issue && (
          <Pressable accessibilityRole="button" onPress={() => void syncBilling(owner).then(() => refreshBillingResource(owner, 'products'))}>
            <Text className="text-amber-950">{t('{issue} Tap to retry.', { issue })}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
