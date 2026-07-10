import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { colors, gradients, radius } from '@/theme/tokens';

const QUICK_FILL = [
  { label: 'Tailoring / Stitching', price: '₹500' },
  { label: 'Alteration Charges', price: '₹150' },
  { label: 'Packaging', price: '₹50' },
];
const GST = ['0%', '5%', '12%', '18%', '28%'];

function Label({ children }: { children: string }) {
  return (
    <Text variant="overline" style={{ letterSpacing: 0.4 }}>
      {children}
    </Text>
  );
}

export default function QuickBill() {
  const insets = useSafeAreaInsets();
  const [gst, setGst] = useState('0%');
  const [qty, setQty] = useState(1);
  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text variant="h1" style={{ flex: 1 }}>
          Instant Bill
        </Text>
        <View style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text variant="captionStrong" color={colors.teal}>
            Not in inventory
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <GradientCard colors={gradients.ai} style={{ padding: 16, borderWidth: 1, borderColor: colors.tintTeal, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 15 }}>💡</Text>
            <Text variant="bodyStrong" color={colors.emerald}>
              When to use this
            </Text>
          </View>
          <Text variant="caption" color={colors.teal700} style={{ lineHeight: 18 }}>
            Bill a one-off item, service charge, custom order, or anything not tracked in your inventory. It won&apos;t update your stock.
          </Text>
        </GradientCard>

        <View style={{ gap: 10 }}>
          <Label>QUICK FILL</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {QUICK_FILL.map((q) => (
              <View key={q.label} style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text variant="bodyStrong">{q.label}</Text>
                <Text variant="caption">{q.price}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={{ gap: 8 }}>
          <Label>ITEM NAME *</Label>
          <Field icon="edit-3" placeholder="e.g. Custom Blouse, Tailoring Charge…" />
        </View>

        <View style={{ gap: 8 }}>
          <Label>DESCRIPTION (OPTIONAL)</Label>
          <View style={{ backgroundColor: colors.tintSlate, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', padding: 14, minHeight: 72 }}>
            <Text variant="body">Brief note that&apos;ll appear on the invoice…</Text>
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Label>UNIT PRICE (₹) *</Label>
          <Field placeholder="0" prefix="₹" />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', padding: 16 }}>
          <View>
            <Text variant="bodyStrong">Quantity</Text>
            <Text variant="caption">
              {qty} × ₹0 = <Text variant="captionStrong" color={colors.teal}>₹0</Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Pressable onPress={() => setQty(Math.max(1, qty - 1))} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="minus" size={16} color={colors.textSecondary} />
            </Pressable>
            <Text variant="h2" style={{ minWidth: 16, textAlign: 'center' }}>
              {qty}
            </Text>
            <Pressable onPress={() => setQty(qty + 1)} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={16} color={colors.white} />
            </Pressable>
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Label>GST RATE</Label>
            <Text variant="caption" color={colors.textTertiary} style={{ fontStyle: 'italic' }}>
              applies to this item
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {GST.map((g) => (
              <View key={g} style={{ flex: 1 }}>
                <Chip label={g} active={g === gst} onPress={() => setGst(g)} />
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
        <Pressable onPress={() => router.push('/customer-select')} style={{ height: 52, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: colors.tintTeal, backgroundColor: colors.tintTealSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="plus" size={18} color={colors.teal} />
          <Text variant="bodyStrong" color={colors.teal} style={{ fontSize: 15 }}>
            Add to Cart
          </Text>
        </Pressable>
        <Text variant="caption" style={{ textAlign: 'center' }}>
          Stock won&apos;t be deducted · Invoice will be generated normally
        </Text>
      </View>
    </View>
  );
}

function Field({ icon, placeholder, prefix }: { icon?: string; placeholder: string; prefix?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: 14, height: 52 }}>
      {icon ? <Icon name={icon} size={18} color={colors.textTertiary} /> : null}
      {prefix ? <Text variant="bodyStrong" color={colors.teal}>{prefix}</Text> : null}
      <Text variant="body">{placeholder}</Text>
    </View>
  );
}
