import { useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, Pressable } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Header } from '@/components/ui/Header';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Search, ChevronRight, ChevronDown, Plus } from '@/components/ui/icons';
import { colors } from '@/constants/colors';
import { useCartStore } from '@/store/cartStore';
import { formatCurrency } from '@/constants/catalog';
import { api } from '@/lib/api';
import { useCustomers } from '@/lib/merchant-data';
import { useLanguage } from '@/components/providers/LanguageProvider';

export default function CustomerSelectScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { items, subtotal, setCustomer } = useCartStore();
  const { data: customers, loading, error } = useCustomers();

  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const filteredCustomers = (customers ?? []).filter(
    (c) =>
      c.name.toLowerCase().includes(query.trim().toLowerCase()) ||
      c.phone?.includes(query.trim())
  );

  function handleSelectCustomer(customerId: string | null) {
    setCustomer(customerId);
    router.push('/invoice/review');
  }

  async function handleAddAndSelect() {
    if (!newName.trim() || saving) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      const { id } = await api<{ id: string }>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({ name: newName.trim(), phone: newPhone.trim() || null }),
      });
      handleSelectCustomer(id);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : t('Could not add customer.'));
    } finally {
      setSaving(false);
    }
  }

  function initials(name: string) {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  return (
    <ScreenWrapper className="bg-background">
      <Header title={t('Select Customer')} />

      <View className="px-4 pt-4 gap-4">
        <Input
          variant="search"
          placeholder={t('Search by name or phone...')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.light.mutedForeground} />}
        />

        <View className="flex-row items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3">
          <Text className="text-2xl">🛍️</Text>
          <Text className="text-sm text-foreground">
            {t(itemCount === 1 ? 'Billing {count} Item · {amount}' : 'Billing {count} Items · {amount}', {
              count: itemCount,
              amount: formatCurrency(subtotal()),
            })}
          </Text>
        </View>

        <Button variant="outline" onPress={() => handleSelectCustomer(null)} disabled={saving}>{t('Continue as walk-in')}</Button>

        <Pressable
          onPress={() => setExpanded((e) => !e)}
          className="flex-row items-center justify-between bg-card border border-border rounded-2xl px-4 py-3.5 active:opacity-90"
        >
          <View className="flex-row items-center gap-3">
            <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
              <Plus size={20} color={colors.light.primary} />
            </View>
            <View>
              <Text className="text-foreground font-semibold">{t('Add new customer')}</Text>
              <Text className="text-muted-foreground text-xs">{t('Save customer details')}</Text>
            </View>
          </View>
          {expanded ? <ChevronDown size={20} color={colors.light.mutedForeground} /> : <ChevronRight size={20} color={colors.light.mutedForeground} />}
        </Pressable>

        {expanded && (
          <View className="bg-card border border-border rounded-2xl p-4 gap-4">
            <Input label={t('Name')} placeholder={t('Customer name')} value={newName} onChangeText={setNewName} />
            <Input
              label={t('Phone (optional)')}
              placeholder={t('Phone number')}
              keyboardType="phone-pad"
              value={newPhone}
              onChangeText={setNewPhone}
            />
            {saveError && <Text className="text-destructive text-sm">{saveError}</Text>}
            <Button onPress={handleAddAndSelect} loading={saving} disabled={!newName.trim()}>{t('Add & Select')}</Button>
          </View>
        )}

        <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px] mt-2">{t('Customers')}</Text>

        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          {filteredCustomers.map((customer, index) => {
            const isLast = index === filteredCustomers.length - 1;
            return (
              <Pressable
                key={customer.id}
                disabled={saving}
                onPress={() => handleSelectCustomer(customer.id)}
                className={`flex-row items-center gap-3 px-4 py-3.5 active:opacity-90 ${
                  !isLast ? 'border-b border-border' : ''
                }`}
              >
                <View className="w-11 h-11 rounded-full bg-primary-light items-center justify-center">
                  <Text className="text-primary font-bold text-sm">{initials(customer.name)}</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-foreground font-semibold">{customer.name}</Text>
                  <Text className="text-muted-foreground text-sm">{customer.phone}</Text>
                </View>
                <ChevronRight size={20} color={colors.light.mutedForeground} />
              </Pressable>
            );
          })}

          {filteredCustomers.length === 0 && (
            <View className="items-center py-8">
              <Text className="text-muted-foreground">{error ?? (loading ? t('Loading customers…') : t('No customers found.'))}</Text>
            </View>
          )}
        </View>
      </View>
    </ScreenWrapper>
  );
}
