import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { GradientCard } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { colors, gradients, radius } from '@/theme/tokens';

const SIZES = [
  { size: 'S', left: 3 },
  { size: 'M', left: 5 },
  { size: 'L', left: 7 },
  { size: 'XL', left: 5 },
  { size: 'XXL', left: 3 },
  { size: '3XL', left: 1 },
];

export default function VariantSelect() {
  const insets = useSafeAreaInsets();
  const [sel, setSel] = useState('S');
  const [qty, setQty] = useState(1);
  const current = SIZES.find((s) => s.size === sel)!;

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <View style={{ paddingTop: 20, paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon="shopping-bag" bg={colors.tintTeal} tint={colors.orange} size={52} iconSize={24} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">Floral Kurti Set</Text>
          <Text variant="captionStrong" color={colors.teal}>
            ₹1,750 / size
          </Text>
        </View>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.tintSlate, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={{ flex: 1, padding: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="h2">Select Size</Text>
          <View style={{ backgroundColor: colors.tintTeal, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text variant="captionStrong" color={colors.teal}>
              {sel} selected
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {SIZES.map((s) => {
            const active = s.size === sel;
            return (
              <Pressable key={s.size} onPress={() => setSel(s.size)} style={{ width: '30.5%', paddingVertical: 14, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, borderColor: active ? colors.teal : colors.border, backgroundColor: active ? colors.tintTeal : colors.card, alignItems: 'center', gap: 2 }}>
                {active ? (
                  <View style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="check" size={12} color={colors.white} />
                  </View>
                ) : null}
                <Text variant="h2" color={active ? colors.teal800 : colors.textPrimary}>
                  {s.size}
                </Text>
                <Text variant="caption" color={active ? colors.teal700 : colors.textTertiary}>
                  {s.left} left
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="alert-triangle" size={14} color={colors.orange} />
          <Text variant="captionStrong" color={colors.orange}>
            Only {current.left} left in {sel}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.tintSlate, borderRadius: radius.md, borderCurve: 'continuous', padding: 16, marginTop: 4 }}>
          <View>
            <Text variant="bodyStrong">Quantity · {sel}</Text>
            <Text variant="caption">
              {qty} × ₹1,750 = <Text variant="captionStrong" color={colors.teal}>{`₹${(qty * 1750).toLocaleString('en-IN')}`}</Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Pressable onPress={() => setQty(Math.max(1, qty - 1))} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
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
      </View>

      <View style={{ padding: 20, paddingBottom: insets.bottom + 16 }}>
        <Pressable onPress={() => router.push('/customer-select')}>
          <GradientCard colors={gradients.revenue} style={{ height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="bodyStrong" color={colors.white} style={{ fontSize: 16 }}>
              {`Add to Cart — ${sel} × ${qty} · ₹${(qty * 1750).toLocaleString('en-IN')}`}
            </Text>
          </GradientCard>
        </Pressable>
      </View>
    </View>
  );
}
