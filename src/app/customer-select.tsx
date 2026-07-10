import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { SectionLabel } from '@/components/ui/section-label';
import { colors, radius } from '@/theme/tokens';
import { useCart } from '@/providers/cart-provider';
import { useCustomers, useAddCustomer } from '@/hooks/use-customers';
import { formatPaise } from '@/lib/format';

export default function CustomerSelect() {
  const insets = useSafeAreaInsets();
  const { count, subtotalPaise, setCustomer } = useCart();
  const { data: customers = [], isLoading } = useCustomers();
  const addCustomer = useAddCustomer();

  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const filtered = customers.filter(
    (c) => c.name.toLowerCase().includes(query.toLowerCase()) || (c.phone ?? '').includes(query),
  );

  function choose(c: { id: string | null; name: string; phone?: string | null }) {
    setCustomer(c);
    router.push('/bill-review');
  }

  async function saveNewCustomer() {
    if (!newName.trim() || addCustomer.isPending) return;
    const created = await addCustomer.mutateAsync({ name: newName.trim(), phone: newPhone.trim() || null });
    choose({ id: created.id, name: created.name, phone: created.phone });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1">Select Customer</Text>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 16, paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 16, height: 48 }}>
          <Icon name="search" size={18} color={colors.textTertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name or phone..."
            placeholderTextColor={colors.textTertiary}
            style={{ flex: 1, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15, color: colors.textPrimary }}
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="shopping-bag" size={16} color={colors.orange} />
          <Text variant="captionStrong" color={colors.textSecondary}>
            Billing {count} item{count === 1 ? '' : 's'} · {formatPaise(subtotalPaise)}
          </Text>
        </View>

        {/* Walk-in + Add new */}
        <Pressable onPress={() => choose({ id: null, name: 'Walk-in' })}>
          <Card elevated style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="user" size={20} color={colors.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">Walk-in customer</Text>
              <Text variant="caption">Bill without saving details</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.textTertiary} />
          </Card>
        </Pressable>

        <Card elevated style={{ gap: adding ? 12 : 0 }}>
          <Pressable onPress={() => setAdding((a) => !a)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={20} color={colors.teal} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">Add new customer</Text>
              <Text variant="caption">Save name & phone</Text>
            </View>
            <Icon name={adding ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
          </Pressable>

          {adding ? (
            <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
              <Field icon="user" placeholder="Customer name" value={newName} onChangeText={setNewName} />
              <Field icon="smartphone" placeholder="Phone (optional)" value={newPhone} onChangeText={setNewPhone} phone />
              <Pressable onPress={saveNewCustomer} disabled={!newName.trim() || addCustomer.isPending} style={{ opacity: newName.trim() ? 1 : 0.5, height: 46, borderRadius: radius.md, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
                {addCustomer.isPending ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text variant="bodyStrong" color={colors.white}>
                    Save & Continue
                  </Text>
                )}
              </Pressable>
            </View>
          ) : null}
        </Card>

        <View style={{ gap: 12 }}>
          <SectionLabel title="Recent Customers" />
          {isLoading ? (
            <View style={{ paddingVertical: 24, alignItems: 'center' }}>
              <ActivityIndicator color={colors.teal} />
            </View>
          ) : filtered.length === 0 ? (
            <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
              <Text variant="caption">{customers.length === 0 ? 'No saved customers yet.' : 'No matches.'}</Text>
            </Card>
          ) : (
            <Card padded={false} elevated style={{ overflow: 'hidden' }}>
              {filtered.map((c, i) => (
                <Pressable key={c.id} onPress={() => choose({ id: c.id, name: c.name, phone: c.phone })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.tintTeal, alignItems: 'center', justifyContent: 'center' }}>
                      <Text variant="amount" color={colors.teal}>
                        {c.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyStrong">{c.name}</Text>
                      <Text variant="caption">{c.phone || 'No phone'}</Text>
                    </View>
                    <Icon name="chevron-right" size={18} color={colors.textTertiary} />
                  </View>
                </Pressable>
              ))}
            </Card>
          )}
        </View>
      </Screen>
    </View>
  );
}

function Field({
  icon,
  placeholder,
  value,
  onChangeText,
  phone,
}: {
  icon: string;
  placeholder: string;
  value: string;
  onChangeText: (t: string) => void;
  phone?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 48 }}>
      <Icon name={icon} size={18} color={colors.textTertiary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        keyboardType={phone ? 'phone-pad' : 'default'}
        style={{ flex: 1, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 15, color: colors.textPrimary }}
      />
    </View>
  );
}
