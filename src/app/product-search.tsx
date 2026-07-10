import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Card, GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Chip } from '@/components/ui/chip';
import { colors, gradients, radius } from '@/theme/tokens';

const CATS = ['All', 'Kurtis', 'Sarees', 'Sets', 'Dupattas'];
const ITEMS = [
  { id: 'p1', name: 'Floral Kurti Set', code: 'KRT-001', price: '₹1,750', qty: '24 pcs', low: false, icon: 'shopping-bag', tint: colors.orange, bg: colors.tintOrange },
  { id: 'p2', name: 'Banarasi Silk Saree', code: 'SAR-012', price: '₹4,500', qty: '6 pcs', low: true, icon: 'gift', tint: colors.rose, bg: colors.tintTeal, selected: 1 },
  { id: 'p3', name: 'Cotton Anarkali', code: 'KRT-007', price: '₹1,400', qty: '3 pcs', low: true, icon: 'shopping-bag', tint: colors.teal, bg: colors.tintTeal },
  { id: 'p4', name: 'Linen Palazzo Set', code: 'SET-003', price: '₹2,100', qty: '18 pcs', low: false, icon: 'layers', tint: colors.purple, bg: colors.tintPurple },
  { id: 'p5', name: 'Embroidered Dupatta', code: 'DUP-009', price: '₹750', qty: '42 pcs', low: false, icon: 'wind', tint: colors.rose, bg: colors.alertBg, selected: 1 },
  { id: 'p6', name: 'Chikankari Kurti', code: 'KRT-014', price: '₹1,600', qty: '11 pcs', low: false, icon: 'shopping-bag', tint: colors.orange, bg: colors.tintOrange },
];

export default function ProductSearch() {
  const insets = useSafeAreaInsets();
  const [cat, setCat] = useState('All');
  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.card, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-left" size={22} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.tintSlate, borderRadius: radius.pill, paddingHorizontal: 16, height: 44 }}>
            <Icon name="search" size={18} color={colors.textTertiary} />
            <Text variant="body">Search products...</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CATS.map((c) => (
            <Chip key={c} label={c} active={c === cat} onPress={() => setCat(c)} />
          ))}
        </ScrollView>
      </View>

      <Screen scroll contentStyle={{ padding: 16, gap: 12, paddingTop: 16, paddingBottom: insets.bottom + 130 }}>
        {ITEMS.map((it) => {
          const selected = !!it.selected;
          return (
            <Card key={it.id} elevated bordered={!selected} style={selected ? { borderWidth: 1.5, borderColor: colors.teal, gap: 10 } : { gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconTile icon={it.icon} bg={it.bg} tint={it.tint} size={44} iconSize={22} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{it.name}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                    <Text variant="caption">{it.code}</Text>
                    <Text variant="captionStrong" color={colors.teal}>
                      {it.price}
                    </Text>
                    <View style={{ backgroundColor: it.low ? colors.alertBg : colors.tintGreen, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text variant="captionStrong" color={it.low ? colors.alertText : colors.emerald700}>
                        {it.qty}
                      </Text>
                    </View>
                  </View>
                </View>
                {selected ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Stepper icon="minus" />
                    <Text variant="bodyStrong">{it.selected}</Text>
                    <Stepper icon="plus" filled />
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}>
                    <Icon name="plus" size={14} color={colors.teal} />
                    <Text variant="captionStrong" color={colors.teal}>
                      Size
                    </Text>
                  </View>
                )}
              </View>
              {selected ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                  <Text variant="caption">
                    {it.selected} × {it.price}
                  </Text>
                  <Text variant="amount" color={colors.teal}>
                    {it.price}
                  </Text>
                </View>
              ) : null}
            </Card>
          );
        })}
      </Screen>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 12, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="bodyStrong">2 items selected</Text>
          <Text variant="amount" color={colors.teal}>
            ₹5,250
          </Text>
        </View>
        <Pressable onPress={() => router.push('/cart')}>
          <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
              Add to Cart
            </Text>
          </GradientCard>
        </Pressable>
      </View>
    </View>
  );
}

function Stepper({ icon, filled }: { icon: string; filled?: boolean }) {
  return (
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: filled ? colors.teal : colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={15} color={filled ? colors.white : colors.textSecondary} />
    </View>
  );
}
