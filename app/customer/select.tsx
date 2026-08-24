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
import { customers, formatCurrency } from '@/constants/mockData';

export default function CustomerSelectScreen() {
  const router = useRouter();
  const { items, subtotal, setCustomer } = useCartStore();

  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.phone.includes(query)
  );

  function handleSelectCustomer(customerId: string) {
    setCustomer(customerId);
    router.push('/invoice/review');
  }

  function handleAddAndSelect() {
    if (!newName.trim() || !newPhone.trim()) return;
    const id = `cust-new-${Date.now()}`;
    customers.push({ id, name: newName.trim(), phone: newPhone.trim() });
    handleSelectCustomer(id);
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
      <Header title="Select Customer" />

      <View className="px-4 pt-4 gap-4">
        <Input
          variant="search"
          placeholder="Search by name or phone..."
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.light.mutedForeground} />}
        />

        <View className="flex-row items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3">
          <Text className="text-2xl">🛍️</Text>
          <Text className="text-sm text-foreground">
            Billing {itemCount} {itemCount === 1 ? 'Item' : 'Items'} · {formatCurrency(subtotal())}
          </Text>
        </View>

        <Pressable
          onPress={() => setExpanded((e) => !e)}
          className="flex-row items-center justify-between bg-card border border-border rounded-2xl px-4 py-3.5 active:opacity-90"
        >
          <View className="flex-row items-center gap-3">
            <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
              <Plus size={20} color={colors.light.primary} />
            </View>
            <View>
              <Text className="text-foreground font-semibold">Add new customer</Text>
              <Text className="text-muted-foreground text-xs">Create a walk-in customer</Text>
            </View>
          </View>
          {expanded ? <ChevronDown size={20} color={colors.light.mutedForeground} /> : <ChevronRight size={20} color={colors.light.mutedForeground} />}
        </Pressable>

        {expanded && (
          <View className="bg-card border border-border rounded-2xl p-4 gap-4">
            <Input label="Name" placeholder="Customer name" value={newName} onChangeText={setNewName} />
            <Input
              label="Phone"
              placeholder="Phone number"
              keyboardType="phone-pad"
              value={newPhone}
              onChangeText={setNewPhone}
            />
            <Button onPress={handleAddAndSelect} disabled={!newName.trim() || !newPhone.trim()}>
              Add & Select
            </Button>
          </View>
        )}

        <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-[0.6px] mt-2">
          Recent customers
        </Text>

        <View className="bg-card border border-border rounded-2xl overflow-hidden">
          {filteredCustomers.map((customer, index) => {
            const isLast = index === filteredCustomers.length - 1;
            return (
              <Pressable
                key={customer.id}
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
              <Text className="text-muted-foreground">No customers found</Text>
            </View>
          )}
        </View>
      </View>
    </ScreenWrapper>
  );
}
